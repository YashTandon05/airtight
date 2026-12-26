import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { PRACTICE_PUZZLE } from "../src/server/load-puzzle.ts";
import { startSite } from "./site.ts";

// Plays the production build in the copy of Chrome you already have. These tests cover
// what only a browser shows: what the page remembers and when it asks the server again.

// Playwright gives each step 30 seconds. Waiting longer lets it say which step failed.
vi.setConfig({ testTimeout: 60_000 });
const [, seven, nine, , , eight] = practice.examples.map(({ rule }) => rule);

let chrome: Browser;
let site: Awaited<ReturnType<typeof startSite>>;
beforeAll(async () => {
  chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 }); // Its first start on a fresh CI machine took up to 13 seconds.
  site = await startSite(PRACTICE_PUZZLE);
}, 90_000);
afterEach(async () => {
  // Release every guest's tabs while the site is still running, including tabs with a simulated clock.
  await Promise.all(chrome.contexts().map((guest) => guest.close()));
}, 30_000);
afterAll(async () => {
  site?.stop();
  await chrome?.close();
}, 30_000);

/** Opens the page as a new guest, or in another tab of one who is already here. */
async function visit(guest?: BrowserContext, url = site.origin) {
  const page = await (guest ?? await chrome.newContext()).newPage();
  await page.goto(url, { waitUntil: "networkidle" }); // By then React answers clicks and typing.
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

async function finishWithTie() {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  await submit(page, nine);
  await see(page, "1 try left");
  await submit(page, nine);
  await see(page, "Best score 9/10");
  return page;
}

const choice = (page: Page) => page.getByRole("combobox", { name: "What to share" });
const link = (page: Page) => page.getByRole("textbox", { name: "Result link" });

test("sharing starts with scores alone and offers only the two best tries", async () => {
  const alex = await finishWithTie();
  expect(await choice(alex).getByRole("option").allTextContents()).toEqual([
    "Scores only", "Include rule from try 2", "Include rule from try 3",
  ]);
  expect(await choice(alex).inputValue()).toBe("scores");
  await press(alex, "Create link");
  const scores = new URL(await link(alex).inputValue());
  expect(scores.origin).toBe(site.origin);
  expect(scores.pathname + scores.search + scores.hash).toMatch(/^\/#result=[a-f0-9-]{36}$/);
  for (const number of [2, 3]) {
    await choice(alex).selectOption({ label: `Include rule from try ${number}` });
    expect(await link(alex).count()).toBe(0);
    await press(alex, "Create link");
    expect(await link(alex).inputValue()).not.toBe(scores.href);
  }
});

test("a second browser sees all scores and both best tries, but only an included rule after finishing", async () => {
  const alex = await finishWithTie();
  await press(alex, "Create link");
  const scores = await link(alex).inputValue();
  await choice(alex).selectOption({ label: "Include rule from try 3" });
  await press(alex, "Create link");
  const included = await link(alex).inputValue();

  const bea = await visit(undefined, scores);
  const friend = bea.getByRole("region", { name: "Friend’s result" });
  async function compare(message: string) {
    await friend.getByText(message, { exact: true }).waitFor();
    const tries = await friend.getByRole("listitem").allInnerTexts();
    expect(tries.map((text) => text.replace(/\s+/g, " "))).toEqual([
      "Try 1 7/10", "Try 2 9/10 Best", "Try 3 9/10 Best",
    ]);
    expect((await friend.innerText()).includes(nine)).toBe(message === nine);
  }
  await compare("Your friend shared scores only.");
  await bea.goto(included);
  await compare("Finish today’s puzzle to see your friend’s rule.");
  await submit(bea, eight);
  await see(bea, "2 tries left");
  await compare("Finish today’s puzzle to see your friend’s rule.");
  await press(bea, "Give up");
  await press(bea, "Finish now");
  await compare(nine);
  await bea.goto(scores);
  await compare("Your friend shared scores only.");
});

test("a shared rule stays out of previews and the whole result disappears at reset", async () => {
  // This rule is absent from the public examples. Its appearance would give the puzzle away.
  const alex = await visit();
  await submit(alex, practice.winning.rule);
  await choice(alex).selectOption({ label: "Include rule from try 1" });
  await press(alex, "Create link");
  const url = await link(alex).inputValue();
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#result=[a-f0-9-]{36}$/);
  const preview = await fetch(url, { headers: { "user-agent": "Twitterbot/1.0" } });
  expect(preview.status).toBe(200);
  expect((await preview.text()).includes(practice.winning.rule)).toBe(false);

  const bea = await visit(undefined, url);
  await see(bea, "Finish today’s puzzle to see your friend’s rule.");
  expect((await bea.content()).includes(practice.winning.rule)).toBe(false);
  await submit(bea, eight);
  await press(bea, "Give up");
  await press(bea, "Finish now");
  await see(bea, practice.winning.rule);

  // Even a clock a day ahead can't close a live link early.
  await bea.clock.install({ time: new Date(Date.now() + 26 * 60 * 60 * 1000) });
  const reopened = await bea.reload({ waitUntil: "networkidle" });
  expect((await reopened!.text()).includes(practice.winning.rule)).toBe(false);
  expect((await bea.content()).includes(practice.winning.rule)).toBe(true);

  // A slow clock can't extend the life of a result that's already open.
  await bea.clock.setSystemTime(new Date(Date.now() - 26 * 60 * 60 * 1000));
  await bea.reload({ waitUntil: "networkidle" });
  await see(bea, practice.winning.rule);
  await bea.clock.fastForward(26 * 60 * 60 * 1000); // Even the longest Pacific day has ended.
  await see(bea, "Today’s links have expired. Refresh for the new puzzle.");
  expect(await bea.getByRole("region", { name: "Friend’s result" }).count()).toBe(0);
  expect((await bea.content()).includes(practice.winning.rule)).toBe(false);
});

test("restoring a suspended result checks the friend's finish again", async () => {
  const alex = await finishWithTie();
  await choice(alex).selectOption({ label: "Include rule from try 2" });
  await press(alex, "Create link");
  const bea = await visit(undefined, await link(alex).inputValue());
  await see(bea, "Finish today’s puzzle to see your friend’s rule.");
  const other = await visit(bea.context());
  await submit(other, practice.winning.rule);
  await see(other, "Best score 10/10");

  // Chrome can restore a page from memory without reloading it.
  await bea.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await bea.getByRole("region", { name: "Friend’s result" }).getByText(nine, { exact: true }).waitFor();
});
