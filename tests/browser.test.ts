import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { PRACTICE_PUZZLE } from "../src/server/load-puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft } from "../src/server/spending.ts";
import "./database.ts";
import { holdQueries } from "./hold-queries.ts";
import { startSite } from "./site.ts";

// Plays the production build in the copy of Chrome you already have. These tests cover
// what only a browser shows: what the page remembers and when it asks the server again.

// Playwright gives each step 30 seconds. Waiting longer lets it say which step failed.
vi.setConfig({ testTimeout: 60_000 });
const [, seven, nine, , , eight] = practice.examples.map(({ rule }) => rule);
const [mia, ben] = practice.cases.map(({ situation }) => situation); // The 7/10 rule lets Mia keep an umbrella for good.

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

test.runIf(process.env.TEST_DATABASE_URL)("a reload during live judging recovers the score without another submission", async ({ onTestFinished }) => {
  await transaction((db) => db.query("insert into ledger default values"));
  let diagnostics = "";
  const live = await startSite(PRACTICE_PUZZLE, (text) => { diagnostics += text; }, process.env.DATABASE_URL);
  onTestFinished(live.stop);
  const page = await visit(undefined, live.origin);
  const rule = "Take a single umbrella and never give it away or sell it.";
  expect(await page.getByText(/OpenAI reads your rule/).isVisible()).toBe(true);
  expect((await page.content()).includes("practice-server-key")).toBe(false);
  const sent = requests(page);
  const gate = await holdQueries("lock table paid_calls in share mode");
  await submit(page, rule);
  await gate.waitFor(1); // The server accepted the submission and is about to reserve its cost.
  await page.reload({ waitUntil: "networkidle" });
  const waiting = await page.getByRole("button", { name: "Scoring…" }).isDisabled({ timeout: 2000 });
  await gate.release();
  expect(waiting).toBe(true);
  await see(page, "2 tries left");
  await see(page, "7/10");
  expect(sent).toHaveLength(1);
  await submit(page, rule);
  await see(page, "1 try left");
  await submit(page, "Take just one umbrella. No gifts or sales.");
  await see(page, "Best score 7/10");
  expect(sent).toHaveLength(3);
  expect(await budgetLeft("play")).toBe(14_982_400);
  expect([rule, "practice-server-key", mia].some((text) => diagnostics.includes(text))).toBe(false);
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

test("a tab suspended before hydration does not restart the server’s midnight countdown", async () => {
  const page = await chrome.newPage();
  await page.addInitScript(() => {
    const elapsed = performance.now.bind(performance);
    performance.now = () => elapsed() + 26 * 60 * 60 * 1000;
  });
  await page.goto(site.origin, { waitUntil: "networkidle" });
  expect(await page.getByText("Today’s links have expired. Refresh for the new puzzle.").count()).toBe(1);
});

test("a full score reply replayed into a new session cannot restore yesterday’s history", async () => {
  const first = await visit();
  const reply = first.waitForResponse("**/api/tries");
  await submit(first, seven);
  await see(first, "2 tries left");
  const response = await reply;
  const saved = { headers: response.headers(), body: await response.body() };
  const other = await visit();
  await other.route("**/api/tries", (route) => route.fulfill(saved));
  await submit(other, eight);
  await other.getByRole("button", { name: "Scoring…" }).waitFor({ state: "hidden" });
  expect(await other.locator(".history details").count()).toBe(0);
  await see(other, "Couldn’t confirm your score. Retry this submission without using an extra try.");
});

test("a reply delayed in transit across reset shows the last score without unlocking the cases", async () => {
  const page = await visit();
  await page.clock.install();
  await page.reload({ waitUntil: "networkidle" });
  await submit(page, seven);
  await see(page, "2 tries left");
  await submit(page, nine);
  await see(page, "1 try left");
  const arrived = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route("**/api/tries", async (route) => {
    const response = await route.fetch();
    arrived.resolve();
    await release.promise;
    await route.fulfill({ response });
  });
  await submit(page, eight);
  await arrived.promise;
  await page.clock.fastForward(26 * 60 * 60 * 1000);
  release.resolve();
  await see(page, "Yesterday’s score was 8/10.");
  expect(await page.getByText("Best score 9/10").count()).toBe(0);
  expect(await page.getByText("Create link").count()).toBe(0);
});

test("a late score replaces yesterday’s play once and cannot be replayed in another browser", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  let submissionId: string;
  const late = async (tab: Page) => {
    await tab.route("**/api/tries", (route) => {
      submissionId ??= route.request().postDataJSON().submissionId;
      return route.fulfill({ json: { lateScore: 8 }, headers: { "X-Submission-Id": submissionId } });
    });
    await submit(tab, eight);
  };
  await late(page);
  const score = "Yesterday’s score was 8/10.";
  await see(page, score);
  expect(await page.locator(".history, .sharing, #rule, .reveal").count()).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.getByText(score).waitFor({ state: "hidden" });
  await page.getByRole("link", { name: "Play today’s puzzle" }).click();
  await editor(page).waitFor();
  expect(await page.getByText(score).count()).toBe(0);

  const friend = await visit();
  await late(friend);
  await see(friend, "Couldn’t confirm your score. Retry this submission without using an extra try.");
  expect(await friend.getByText(score).count()).toBe(0);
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

/** Every request that asks the server to do something, from now on. */
function requests(page: Page) {
  const sent: unknown[] = [];
  page.on("request", (request) => void (request.method() === "POST" && sent.push(request.postDataJSON())));
  return sent;
}

const reported = (part: Locator) => part.getByText("Reported", { exact: true }).waitFor();
const disagree = (part: Locator) => part.getByRole("button", { name: /^I disagree/ });
async function report(page: Page, part: Locator) {
  await disagree(part).click();
  await press(page, "Send report");
  await reported(part);
}

test("only Send report sends a verdict, and the score, tries and draft stay as they were", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  await editor(page).fill("Take one umbrella.");
  const sent = requests(page);
  const miss = page.locator(".history article", { hasText: mia });
  for (const cancel of [() => press(page, "Cancel"), () => page.keyboard.press("Escape")]) {
    await disagree(miss).click();
    await see(page, "Was your rule misread?");
    await cancel();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  expect(sent).toEqual([]);

  await report(page, miss);
  expect(sent).toEqual([{ gameId: expect.any(String), disagree: 1, situation: mia }]);
  await see(page, "2 tries left");
  await see(page, "7/10");
  expect(await editor(page).inputValue()).toBe("Take one umbrella.");
  await page.reload({ waitUntil: "networkidle" });
  await reported(miss);
  expect(await disagree(page.locator(".history")).count()).toBe(1); // The other miss is still theirs to question.
});

test("a finished page can report a match on the best try and a miss on the last one", async () => {
  const page = await visit();
  await submit(page, eight);
  await see(page, "2 tries left");
  await submit(page, nine);
  await see(page, "1 try left");
  await submit(page, seven);
  await see(page, "Best score 9/10");
  const sent = requests(page);
  const cases = page.locator(".cases li");
  expect(await disagree(cases).count()).toBe(10);
  await report(page, cases.filter({ hasText: ben }));

  const last = page.getByRole("list", { name: "Your tries" }).getByRole("listitem").nth(2);
  await last.getByText("What went wrong").click();
  await report(page, last.locator("article", { hasText: mia }));
  expect(sent).toMatchObject([{ disagree: 2, situation: ben }, { disagree: 3, situation: mia }]);
  await see(page, "Best score 9/10");
});

test("the report form stays open and usable when a score arrives behind it", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  let release = () => {};
  const held = new Promise<void>((resolve) => void (release = resolve));
  await page.route("**/api/tries", async (route) => {
    await held;
    await route.continue();
  }, { times: 1 });
  await submit(page, eight);
  await disagree(page.locator(".history article", { hasText: mia })).click();
  release();
  await see(page, "1 try left");
  expect(await page.getByRole("dialog").isVisible()).toBe(true);
  await press(page, "Cancel");
  await editor(page).fill("Take one umbrella."); // A form that's hidden but still open would block the page.
});

test("the last score leaves an open report for the player to send", async () => {
  const page = await visit();
  await submit(page, eight);
  await see(page, "2 tries left");
  await submit(page, seven);
  await see(page, "1 try left");
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/tries", async (route) => {
    await promise;
    await route.continue();
  }, { times: 1 });
  await submit(page, nine);
  await disagree(page.locator(".history details[open] article", { hasText: mia })).click();
  const sent = requests(page);
  resolve();
  await see(page, "Best score 9/10");
  expect(await page.getByRole("dialog").isVisible()).toBe(true);
  expect(sent).toEqual([]);
  await press(page, "Send report");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  expect(sent).toEqual([{ gameId: expect.any(String), disagree: 2, situation: mia }]);
  const second = page.getByRole("list", { name: "Your tries" }).getByRole("listitem").nth(1);
  await second.getByText("What went wrong").click();
  await reported(second.locator("article", { hasText: mia }));
});

test("a report whose reply got lost can be sent again", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  let replies = 0;
  await page.route("**/api/tries", async (route) => {
    if (replies++) return route.continue();
    await route.fetch(); // The server keeps the report, but the reply never arrives.
    return route.abort();
  });
  const miss = page.locator(".history article", { hasText: mia });
  await disagree(miss).click();
  await press(page, "Send report");
  await see(page, "Couldn’t confirm your report. Send it again.");
  expect(await page.getByRole("dialog").getByRole("button").allTextContents()).toEqual(["Close", "Send report"]); // Too late to cancel.
  await press(page, "Send report");
  await reported(miss);
  expect(replies).toBe(2);
});

test("the demo has no try to report", async () => {
  const page = await visit();
  await press(page, seven);
  const demo = page.getByRole("region", { name: "Demo" });
  await demo.getByText(mia).waitFor();
  expect(await disagree(demo).count()).toBe(0);
});
