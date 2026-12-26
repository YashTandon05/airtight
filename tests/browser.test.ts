import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { PRACTICE_PUZZLE } from "../src/server/load-puzzle.ts";
import { startSite } from "./site.ts";

// Plays the production build in the copy of Chrome you already have. These tests cover
// what only a browser shows: what the page remembers and when it asks the server again.

// Playwright gives each step 30 seconds. Waiting longer lets it say which step failed.
vi.setConfig({ testTimeout: 60_000 });
const [, seven, , , , eight] = practice.examples.map(({ rule }) => rule);

let chrome: Browser;
let site: Awaited<ReturnType<typeof startSite>>;
beforeAll(async () => {
  chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 }); // Its first start on a fresh CI machine took up to 13 seconds.
  site = await startSite(PRACTICE_PUZZLE);
}, 90_000);
afterAll(async () => {
  site?.stop();
  await chrome?.close();
});

/** Opens the page as a new guest, or in another tab of one who is already here. */
async function visit(guest?: BrowserContext) {
  const page = await (guest ?? await chrome.newContext()).newPage();
  await page.goto(site.origin, { waitUntil: "networkidle" }); // By then React answers clicks and typing.
  return page;
}

const editor = (page: Page) => page.getByRole("textbox", { name: "Your rule" });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const see = (page: Page, text: string) => page.getByText(text, { exact: true }).waitFor();

async function submit(page: Page, rule: string) {
  await editor(page).fill(rule);
  await press(page, "Submit rule");
}

test("a score whose reply got lost comes back without spending another try", async () => {
  const page = await visit();
  const sent: string[] = [];
  await page.route("**/api/tries", async (route) => {
    sent.push(route.request().postDataJSON().submissionId);
    if (sent.length === 1) {
      await route.fetch(); // The server scores it, but the reply never arrives.
      return route.abort();
    }
    if (sent.length === 2) return route.fulfill({ status: 429, json: { error: "Too many requests." } });
    return route.continue();
  });
  await submit(page, seven);
  await press(page, "Retry submission");
  await see(page, "Too many requests.");
  await press(page, "Retry submission");
  await see(page, "2 tries left");
  expect(sent).toEqual([sent[0], sent[0], sent[0]]);
});

test("canceling keeps the draft and both tries", async () => {
  const page = await visit();
  await submit(page, eight);
  await see(page, "2 tries left");
  await editor(page).fill("Take one umbrella.");
  for (const cancel of [() => press(page, "Cancel"), () => page.keyboard.press("Escape")]) {
    await press(page, "Give up");
    await see(page, "Finish with 8/10?");
    await cancel();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  await see(page, "2 tries left");
  expect(await editor(page).inputValue()).toBe("Take one umbrella.");
});

test("an old tab catches up with another tab's score when its own rule is refused", async () => {
  const guest = await chrome.newContext();
  const [old, current] = [await visit(guest), await visit(guest)];
  await submit(current, eight);
  await see(current, "2 tries left");
  await old.route("**/api/tries", (route) => route.fulfill({ status: 503, json: { error: "No try used." } }));
  await submit(old, seven);
  await see(old, "2 tries left");
  await old.getByRole("button", { name: "Give up", exact: true }).waitFor();
});
