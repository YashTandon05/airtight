import { execFileSync } from "node:child_process";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import { pacificDay } from "../src/server/daily.ts";
import { PRACTICE_PUZZLE, savePuzzle } from "../src/server/load-puzzle.ts";
import { measurements } from "../src/server/measurements.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft } from "../src/server/spending.ts";
import "./database.ts";
import { holdQueries } from "./hold-queries.ts";
import { leaveInPlay } from "./simulated-judge.ts";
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
  site = await startSite({ puzzleFile: PRACTICE_PUZZLE });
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

/** The page says when a score appeared without making anyone wait, so its last message can take a moment. */
const timed = (tries: number) => vi.waitFor(async () => {
  const { days: [today] } = await measurements();
  const times = [today.fresh_feedback_ms, today.waited_feedback_ms, today.reused_feedback_ms, today.retried_feedback_ms];
  expect(times.flat()).toHaveLength(tries);
  return today;
}, { timeout: 5000 });
const MINUTE = 60_000;

test("a score whose reply got lost comes back without spending another try, timed from the first press", async () => {
  const page = await visit();
  await page.clock.install();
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
  const timing = page.waitForResponse("**/api/measurements", { timeout: 10_000 });
  await submit(page, seven);
  await press(page, "Retry submission");
  await see(page, "Too many requests.");
  await page.clock.fastForward(MINUTE);
  await press(page, "Retry submission");
  await see(page, "2 tries left");
  expect(sent).toEqual([sent[0], sent[0], sent[0]]);
  const recorded = await timing;
  expect(recorded.status()).toBe(204);
  expect(recorded.request().postDataJSON()).toEqual({ submissionId: sent[0], feedbackMs: expect.any(Number) });
  expect(recorded.request().postDataJSON().feedbackMs).toBeGreaterThan(MINUTE);
});

const savePractice = () => transaction((db) => savePuzzle(db, puzzleSchema.parse(practice)));

/** Starts what a host would run, on a day nobody has opened yet. Only OpenAI's replies are simulated. */
async function startLiveSite({ puzzleSaved = true } = {}) {
  await transaction(async (db) => {
    await db.query("truncate puzzles, daily_games, ledger, paid_calls, daily_calls cascade");
    await db.query("insert into ledger default values");
  });
  if (puzzleSaved) await savePractice();
  let diagnostics = "";
  const { origin, stop } = await startSite({ liveDatabase: process.env.DATABASE_URL, captureDiagnostics: (text) => { diagnostics += text; } });
  onTestFinished(stop);
  return { origin, wasLogged: (text: string) => diagnostics.includes(text) };
}

test.runIf(process.env.TEST_DATABASE_URL)("a host without a saved puzzle says which command saves one, then opens the day with it", async () => {
  const live = await startLiveSite({ puzzleSaved: false });
  expect((await fetch(live.origin)).status).toBe(500);
  await expect.poll(() => live.wasLogged("npm run save:puzzle")).toBe(true);
  await savePractice();
  await see(await visit(undefined, live.origin), practice.title);
});

test.runIf(process.env.TEST_DATABASE_URL)("a reload during live judging recovers the score without another submission", async () => {
  const live = await startLiveSite();
  const page = await visit(undefined, live.origin);
  const rule = "Take a single umbrella and never give it away or sell it.";
  expect(await page.getByText(/OpenAI reads your rule/).isVisible()).toBe(true);
  expect((await page.content()).includes("practice-server-key")).toBe(false);
  const sent = requests(page);
  await page.clock.install();
  const gate = await holdQueries("lock table paid_calls in share mode");
  await submit(page, rule);
  await gate.waitFor(1); // The server accepted the submission and is about to reserve its cost.
  await page.clock.fastForward(MINUTE); // The player waits, then loses patience.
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
  expect(await budgetLeft("play")).toBe(14_991_200);
  const { fresh_feedback_ms: fresh, reused_feedback_ms: reused } = await timed(3);
  expect([fresh.length, reused.length]).toEqual([2, 1]);
  // The reload doesn't restart the first score's clock, and the other two have clocks of their own.
  expect([fresh[1] > MINUTE, fresh[0] < MINUTE, reused[0] < MINUTE]).toEqual([true, true, true]);
  expect([rule, "practice-server-key", mia].some(live.wasLogged)).toBe(false);
});

test.runIf(process.env.TEST_DATABASE_URL)("the measurements follow a player from a miss to a friend's own game, and match the ledger", async () => {
  const live = await startLiveSite();
  const alex = await visit(undefined, live.origin);
  await alex.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: live.origin });
  await submit(alex, seven);
  await see(alex, "2 tries left");
  await submit(alex, nine); // The first answer leaves out a case, so the reading is paid for twice.
  await see(alex, "This rule couldn't be scored. No try used.");
  await press(alex, "Retry submission");
  await see(alex, "1 try left");
  await submit(alex, practice.winning.rule);
  await see(alex, "Best score 10/10");
  await press(alex, "Create link");
  await press(alex, "Copy link");
  await see(alex, "Link copied.");
  const copied = await alex.evaluate(() => navigator.clipboard.readText());

  const bea = await visit(undefined, copied);
  await see(bea, "Your friend shared scores only.");
  await transaction((db) => db.query("update daily_calls set calls = 60")); // Both share a network, and it has no new readings left.
  const refused = "Take one umbrella and keep it dry.";
  await submit(bea, refused);
  await bea.getByText("Your network has reached today's limit").waitFor();
  await submit(bea, seven); // The first try's judgment is still there.
  await see(bea, "2 tries left");
  await press(bea, "Give up");
  await press(bea, "Finish now");
  await see(bea, "Best score 7/10");
  await timed(4);

  const summary = execFileSync(process.execPath, ["scripts/measurements.ts"], { encoding: "utf8" });
  console.log(summary); // For anyone running this rehearsal by hand.
  expect(summary.replace(/\d+ ms/g, "N ms")).toBe(`\
Rehearsal on ${pacificDay()}, judged by gpt-6.1-terra-v1. The counts can still change.
  Players            2, counting each guest once a day. 0 had scored on an earlier day.
  Revisions          2, by 1 of the 2 players with a miss
  Finishes           2 of 2 players, 1 with a perfect score
  Shared results     1 link created, 1 copied
  Resulting games    1, from 1 guest who opened a link before playing
  Submissions        5, of which 4 scored
  Failed submissions 1. A retry may have scored.
  Cap refusals       0 submissions for the budget, 1 for the network limit
                     0 other guests found the budget spent
  Tries              4. 2 had a fresh judgment, 0 waited for one being read, 1 reused one and 1 took a retry.
  Time to feedback   fresh    p50 N ms, p95 N ms (2 of 2 timed)
                     reused   p50 N ms, p95 N ms (1 of 1 timed)
                     retried  p50 N ms, p95 N ms (1 of 1 timed)
  Paid calls         4, for 3 judgments and 1 reading that gave none
  Cost               $0.017600 settled
  Per finished game  $0.008800
`);
  expect(await budgetLeft("play")).toBe(15_000_000 - 4 * 4400);
  await expect.poll(() => live.wasLogged("/api/measurements")).toBe(true);
  const linkId = new URL(copied).hash.replace("#result=", "");
  expect([seven, nine, refused, practice.winning.rule, linkId].some(live.wasLogged)).toBe(false);
});

test.runIf(process.env.TEST_DATABASE_URL)("everyone who finds the budget spent is counted once, even if they never get to submit a rule", async () => {
  const live = await startLiveSite();
  const alex = await visit(undefined, live.origin);
  await submit(alex, seven);
  await see(alex, "2 tries left");
  await leaveInPlay(1000); // A tenth of a cent.
  const turnedAway = (guests: number) => vi.waitFor(async () => {
    expect((await measurements()).days).toMatchObject([{ submissions: 1, turned_away: guests }]);
  }, { timeout: 5000 });
  const bea = await visit(undefined, live.origin);
  await bea.getByText("You can still explore today’s puzzle in the demo.").waitFor();
  expect(await editor(bea).count()).toBe(0);
  await turnedAway(1);
  for (const page of [bea, alex]) await page.reload({ waitUntil: "networkidle" });
  await alex.getByText("Your scores and tries are safe.").waitFor();
  await turnedAway(2);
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

test("another tab's score doesn't stop the clock of a submission that is still waiting", async () => {
  const guest = await chrome.newContext();
  const [old, current] = [await visit(guest), await visit(guest)];
  await old.clock.install();
  const reported: { status: number; feedbackMs: number }[] = [];
  old.on("response", (response) => {
    if (!response.url().endsWith("/api/measurements")) return;
    reported.push({ status: response.status(), feedbackMs: response.request().postDataJSON().feedbackMs });
  });
  await old.route("**/api/tries", (route) => route.fulfill({ status: 503, json: { error: "No try used." } }), { times: 1 });
  await submit(current, eight);
  await see(current, "2 tries left");
  await submit(old, seven);
  await see(old, "2 tries left"); // The refusal made this tab catch up with the other one.
  await expect.poll(() => reported).toMatchObject([{ status: 404 }]);
  await old.clock.fastForward(MINUTE);
  await press(old, "Retry submission");
  await see(old, "1 try left");
  await expect.poll(() => reported).toMatchObject([{ status: 404 }, { status: 204 }]);
  expect(reported[1].feedbackMs).toBeGreaterThan(MINUTE);
});

test("a computer clock set back during a reading leaves that score untimed, not instant", async () => {
  const page = await visit();
  await page.clock.install();
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/tries", async (route) => {
    await promise;
    await route.continue();
  }, { times: 1 });
  const measured = () => page.waitForResponse("**/api/measurements", { timeout: 10_000 });
  const first = measured();
  await submit(page, seven);
  await page.clock.setSystemTime(new Date(Date.now() - MINUTE));
  resolve();
  await see(page, "2 tries left");
  expect((await first).status()).toBe(400);
  const second = measured();
  await submit(page, eight);
  expect((await second).status()).toBe(204);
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

test("a link counts as copied once someone copies it, with the button or by hand", async () => {
  const alex = await finishWithTie();
  await alex.context().grantPermissions(["clipboard-write"], { origin: site.origin });
  const recorded: unknown[] = [];
  alex.on("response", (response) => {
    if (!response.url().endsWith("/api/measurements") || response.status() !== 204) return;
    const measurement = response.request().postDataJSON();
    if ("copied" in measurement) recorded.push(measurement);
  });
  // The page says which kind of link it was. The link itself stays out of the measurement.
  const [scores, withRule] = ["scores", 2].map((copied) => ({ gameId: expect.any(String), copied }));
  await press(alex, "Create link");
  await press(alex, "Copy link");
  await see(alex, "Link copied.");
  await expect.poll(() => recorded).toEqual([scores]);

  await alex.evaluate(() => void (navigator.clipboard.writeText = () => Promise.reject(new Error("Blocked"))));
  await choice(alex).selectOption({ label: "Include rule from try 2" });
  await press(alex, "Create link");
  await press(alex, "Copy link");
  await see(alex, "Select and copy the link above.");
  await alex.waitForLoadState("networkidle");
  expect(recorded).toEqual([scores]); // Nothing is on the clipboard yet.
  await alex.keyboard.press("ControlOrMeta+C");
  await expect.poll(() => recorded).toEqual([scores, withRule]);
});

test("play and sharing carry on when nothing can be measured", async () => {
  const guest = await chrome.newContext({ permissions: ["clipboard-write"] });
  await guest.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", { get() { throw new DOMException("Blocked", "SecurityError"); } });
  });
  const page = await visit(guest);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => void errors.push(message)); // Includes promises that nobody caught.
  await page.route("**/api/measurements", (route) => route.abort());
  await submit(page, practice.winning.rule);
  await see(page, "Best score 10/10");
  await press(page, "Create link");
  const lost = page.waitForEvent("requestfailed", { timeout: 10_000 });
  await press(page, "Copy link");
  await see(page, "Link copied.");
  expect((await lost).url()).toContain("/api/measurements");
  expect(errors).toEqual([]);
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
  await page.waitForLoadState("networkidle"); // The first two scores have been timed.
  const timing = page.waitForResponse("**/api/measurements", { timeout: 10_000 });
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
  expect((await timing).status()).toBe(204); // It may be late, but the player did see it.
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

/** Every request that asks the server to do something, from now on. Measurements only tell it something. */
function requests(page: Page) {
  const sent: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && !request.url().endsWith("/api/measurements")) sent.push(request.postDataJSON());
  });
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
