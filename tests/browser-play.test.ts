import { execFileSync } from "node:child_process";
import { type Page } from "playwright-core";
import { expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { editor, link, press, reported, see, submit } from "../scripts/player.ts";
import { dateline } from "../src/game/dateline.ts";
import { pacificDay } from "../src/server/daily.ts";
import { feedbackTimes, measurements } from "../src/server/measurements.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft } from "../src/server/spending.ts";
import { chrome, eight, mia, nine, onScreen, requests, seven, site, visit, visitOnSmallPhone } from "./chrome.ts";
import { holdQueries } from "./hold-queries.ts";
import { savePractice, startLiveSite } from "./live-site.ts";
import { leaveInPlay } from "./simulated-judge.ts";

/** The page says when a score appeared without making anyone wait, so its last message can take a moment. */
const timed = (tries: number) => vi.waitFor(async () => {
  const { days: [today] } = await measurements();
  expect(feedbackTimes(today)).toHaveLength(tries);
  return today;
}, { timeout: 5000 });
const MINUTE = 60_000;
/** What Next asks for when the page refreshes itself. */
const refreshes = (url: URL) => url.searchParams.has("_rsc");

test.each([360, 1280])("the daily story leads to all banned words and the editor at %ipx", async (width) => {
  const page = await chrome.newPage({ viewport: { width, height: 800 } });
  await page.goto(site.origin, { waitUntil: "networkidle" });
  await see(page, practice.goal);
  const wordmark = page.getByRole("img", { name: "Airtight", exact: true });
  expect(await onScreen(wordmark)).toBe(true);
  expect(await editor(page).isVisible()).toBe(false);
  const banned = page.getByRole("region", { name: "Banned words" });
  expect(await banned.isVisible()).toBe(false);
  const settingsShown = () => page.getByText(practice.setting, { exact: true }).filter({ visible: true }).count();
  expect(await settingsShown()).toBe(0);
  await press(page, "Write a rule");
  expect(await settingsShown()).toBe(1);
  expect(await banned.getByRole("listitem").allInnerTexts()).toEqual(practice.bannedForms);
  await see(page, "3 tries left");
  await editor(page).fill("Borrow one umbrella.");
  await see(page, "3/15 words");
  await see(page, "Replace the highlighted words.");
  expect(await page.getByRole("button", { name: "Submit rule" }).isDisabled()).toBe(true);
  await press(page, "Back to story");
  await page.getByText("Read the setting", { exact: true }).click();
  expect(await settingsShown()).toBe(1);
  await press(page, "Write a rule");
  expect(await settingsShown()).toBe(1);
  const help = page.getByText("How to play", { exact: true });
  await help.click();
  await see(page, "Your best score counts.");
  expect(await onScreen(wordmark)).toBe(true);
  await help.click();
  expect(await editor(page).inputValue()).toBe("Borrow one umbrella.");
  await submit(page, seven);
  await see(page, "2 tries left");
  await see(page, mia);
  await page.reload({ waitUntil: "networkidle" });
  expect(await editor(page).isVisible()).toBe(true);
  await submit(page, nine);
  await see(page, "1 try left");
  await see(page, "9/10");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
});

test("the smallest phone opens with the number, the date and Write a rule on the screen", async () => {
  const page = await chrome.newPage({ viewport: { width: 320, height: 568 } });
  await page.goto(site.origin, { waitUntil: "networkidle" });
  expect(await onScreen(page.getByText(dateline(pacificDay()), { exact: true }))).toBe(true);
  expect(await onScreen(page.getByRole("button", { name: "Write a rule" }))).toBe(true);
});

test.runIf(process.env.TEST_DATABASE_URL)("a returning player starts the next Pacific day with the story again", async () => {
  const live = await startLiveSite();
  await live.control({ now: "2026-07-15T23:50:00-07:00" });
  const page = await visit(undefined, live.origin);
  await submit(page, seven);
  await see(page, "2 tries left");

  await live.control({ now: "2026-07-16T00:00:05-07:00" });
  await page.reload({ waitUntil: "networkidle" });
  expect(await editor(page).isVisible()).toBe(false);
  await press(page, "Write a rule");
  await see(page, "3 tries left");
  await see(page, "Banned words");
});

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
    if (sent.length === 3) return route.fulfill({ status: 429, contentType: "text/plain", body: "Rate limited" });
    return route.continue();
  });
  const timing = page.waitForResponse("**/api/measurements", { timeout: 10_000 });
  await submit(page, seven);
  await see(page, "Couldn’t confirm your score. Retry this submission without using an extra try.");
  await editor(page).press("End");
  await editor(page).press("Space"); // The same words are still the same submission.
  await press(page, "Retry submission");
  await see(page, "Too many requests.");
  await press(page, "Retry submission");
  await see(page, "Too many requests. Try again in a minute.");
  await page.clock.fastForward(MINUTE);
  await press(page, "Retry submission");
  await see(page, "2 tries left");
  expect(sent).toEqual([sent[0], sent[0], sent[0], sent[0]]);
  const recorded = await timing;
  expect(recorded.status()).toBe(204);
  expect(recorded.request().postDataJSON()).toEqual({ submissionId: sent[0], feedbackMs: expect.any(Number) });
  expect(recorded.request().postDataJSON().feedbackMs).toBeGreaterThan(MINUTE);
});

test.runIf(process.env.TEST_DATABASE_URL)("a host without a saved puzzle says which command saves one, then opens the day with it", async () => {
  const live = await startLiveSite({ puzzleSaved: false });
  expect((await fetch(live.origin)).status).toBe(500);
  await expect.poll(() => live.wasLogged("npm run save:puzzles")).toBe(true);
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
  const other = await visit(page.context(), live.origin);
  await editor(other).fill("Share one umbrella.");
  await page.clock.install();
  const gate = await holdQueries("lock table paid_calls in share mode");
  await submit(page, rule);
  await gate.waitFor(1); // The server accepted the submission and is about to reserve its cost.
  await other.reload({ waitUntil: "networkidle" });
  await page.clock.fastForward(MINUTE); // The player waits, then loses patience.
  const unanswered = Promise.withResolvers<void>();
  await page.route(refreshes, () => unanswered.resolve(), { times: 1 });
  await page.reload({ waitUntil: "networkidle" });
  const waiting = await page.getByRole("button", { name: "Scoring…" }).isDisabled({ timeout: 2000 });
  await unanswered.promise;
  await gate.release();
  expect(waiting).toBe(true);
  await page.clock.fastForward(10_000); // The page asks again even if its first check never gets an answer.
  await see(page, "2 tries left");
  await see(page, "7/10");
  expect(sent).toHaveLength(1);
  await see(other, "2 tries left");
  expect(await editor(other).inputValue()).toBe("Share one umbrella.");
  expect(await other.locator("#problem").innerText()).toBe(""); // Its own rule wasn't the one being scored.
  await submit(page, "Take just one umbrella. No gifts or sales.");
  await see(page, "1 try left");
  await submit(page, rule);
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
  await press(alex, "Copy message");
  await see(alex, "Message copied.");
  const copied = (await alex.evaluate(() => navigator.clipboard.readText())).split(/\s/).at(-1)!;

  const bea = await visit(undefined, copied);
  await see(bea, "Your friend shared scores only.");
  await transaction((db) => db.query("update daily_calls set calls = 12")); // Both share a network, and it has no new readings left.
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
  Cap refusals       0 submissions for the budget, 1 for request limits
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

test("a rule that the Back button restores is counted, checked and ready to submit", async () => {
  const page = await visit();
  await submit(page, eight);
  await see(page, "2 tries left");
  for (const [rule, message] of [["Borrow one umbrella.", "Replace the highlighted words."], ["Share one umbrella.", ""]]) {
    await editor(page).fill(rule);
    await page.goto(`${site.origin}/icon.svg`);
    await page.goBack({ waitUntil: "networkidle" });
    expect(await editor(page).inputValue()).toBe(rule);
    await see(page, "3/15 words");
    expect(await page.locator("#problem").innerText()).toBe(message);
    expect(await page.getByRole("button", { name: "Submit rule" }).isEnabled()).toBe(!message);
  }
  const scored = Promise.withResolvers<void>();
  await page.route("**/api/tries", async (route) => {
    await route.fetch();
    scored.resolve(); // The player has left before the reply arrives.
  });
  await submit(page, seven);
  await scored.promise;
  await page.goto(`${site.origin}/icon.svg`);
  await page.goBack({ waitUntil: "networkidle" });
  await see(page, "1 try left");
  expect(await editor(page).inputValue()).toBe(seven);
  await see(page, "Change your rule to try again.");
});

test("a rule survives a reload, before and after it scores", async () => {
  const page = await visit();
  await editor(page).fill("Share one umbrella.");
  await page.reload({ waitUntil: "networkidle" });
  expect(await editor(page).inputValue()).toBe("Share one umbrella.");
  await see(page, "3/15 words");
  await submit(page, seven);
  await see(page, "2 tries left");
  await page.reload({ waitUntil: "networkidle" });
  expect(await editor(page).inputValue()).toBe(seven);
  await see(page, "Change your rule to try again.");
  const draft = `${seven} Dry it first.`;
  await editor(page).fill(draft);
  await page.reload({ waitUntil: "networkidle" });
  expect(await editor(page).inputValue()).toBe(draft);
  expect(await page.getByRole("button", { name: "Submit rule" }).isEnabled()).toBe(true);
});

test("what a returning player writes before the page's code arrives is kept", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  const arrived = Promise.withResolvers<void>();
  await page.route("**/_next/static/**/*.js", async (route) => {
    await arrived.promise;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await editor(page).fill("Share one umbrella.");
  arrived.resolve();
  await see(page, "3/15 words");
  expect(await editor(page).inputValue()).toBe("Share one umbrella.");
  expect(await page.getByRole("button", { name: "Submit rule" }).isEnabled()).toBe(true);
});

test("a rule stays in the box after it scores, but only different words can use another try", async () => {
  const page = await visit();
  const sent = requests(page);
  const button = page.getByRole("button", { name: "Submit rule" });
  await submit(page, `${seven} `); // Phone keyboards add the space.
  await see(page, "2 tries left");
  expect(await editor(page).inputValue()).toBe(seven);
  await button.click({ force: true }); // The second half of a double tap.
  const hint = page.getByText("Change your rule to try again.");
  expect([await button.isDisabled(), await hint.isVisible()]).toEqual([true, true]);

  await editor(page).fill(seven.slice(0, -1));
  expect([await button.isDisabled(), await hint.isVisible()]).toEqual([false, false]);
  await editor(page).fill(seven);
  expect([await button.isDisabled(), await hint.isVisible()]).toEqual([true, true]);
  await submit(page, eight);
  await see(page, "1 try left");
  await submit(page, seven); // Going back to an earlier rule is a choice.
  await see(page, "Best score 8/10");
  expect(sent).toHaveLength(3);
});

test.runIf(process.env.TEST_DATABASE_URL)("a reading that fails after a reload leaves the rule to submit again", async () => {
  const live = await startLiveSite();
  const page = await visit(undefined, live.origin);
  await live.control({ openAI: "hold" });
  await submit(page, nine);
  await page.getByRole("button", { name: "Scoring…" }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Scoring…" }).waitFor();
  await live.control({ openAI: "answer" }); // The first answer leaves out a case.
  await see(page, "This rule couldn’t be scored. No try used.");
  await see(page, "3 tries left");
  expect(await editor(page).inputValue()).toBe(nine);
  await press(page, "Submit rule");
  await see(page, "2 tries left");
});

test("a page that loses its connection after a refusal keeps the rule and the message", async () => {
  const page = await visit();
  await page.route("**/api/tries", (route) => route.fulfill({ status: 503, json: { error: "No try used." } }));
  await page.route(refreshes, (route) => route.abort(), { times: 1 });
  const loads: Page[] = [];
  page.on("load", (loaded) => void loads.push(loaded));
  const refreshed = page.waitForResponse((response) => refreshes(new URL(response.url())));
  await submit(page, seven);
  await refreshed;
  await see(page, "No try used.");
  expect(await editor(page).inputValue()).toBe(seven);
  expect(loads).toEqual([]);
});

test("a page whose code never arrives says what to do", async () => {
  const page = await chrome.newPage();
  await page.clock.install();
  await page.route("**/*.js", (route) => route.abort());
  await page.goto(site.origin);
  const notice = page.getByText("Airtight didn’t finish loading. Refresh to try again, or update your browser.");
  expect(await notice.isVisible()).toBe(false);
  await page.clock.fastForward(3000);
  await notice.waitFor();
});

test("a game on a translated page can be played to the end, with its counts up to date", async () => {
  const page = await visit();
  await page.evaluate(() => {
    // Google's translator replaces every text with new elements, now and whenever one appears. This keeps the wording.
    function translate(root: Node) {
      const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const found = root instanceof Text ? [root] : [];
      while (texts.nextNode()) found.push(texts.currentNode as Text);
      for (const text of found) {
        if (!text.data.trim() || text.parentElement?.closest("font, script, style, textarea, [translate=no]")) continue;
        const replacement = document.createElement("font");
        replacement.textContent = text.data;
        text.replaceWith(replacement);
      }
    }
    translate(document.body);
    new MutationObserver((changes) => changes.forEach(({ addedNodes }) => addedNodes.forEach(translate)))
      .observe(document.body, { childList: true, subtree: true });
  });
  await editor(page).pressSequentially("Borrow an umbrella");
  await see(page, "3/15 words");
  await see(page, "18/120 characters");
  expect(await page.locator("mark").allInnerTexts()).toEqual(["Borrow"]);
  await submit(page, seven);
  await see(page, "2 tries left");
  await submit(page, eight);
  await see(page, "1 try left");
  await press(page, "Give up");
  await see(page, "Finish with 8/10?");
  await see(page, "You’ll give up your last try and see all ten cases. You can’t undo this.");
  await press(page, "Finish now");
  await see(page, "Best score 8/10");
});

test("an arrow key opens the examples, and the rule that one replaces can come back", async () => {
  const page = await visit();
  await editor(page).fill("Share one umbrella.");
  const examples = page.getByRole("combobox", { name: "Load an example" });
  await examples.focus();
  await page.keyboard.press("ArrowDown");
  expect(await editor(page).inputValue()).toBe("Share one umbrella.");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect.poll(() => editor(page).inputValue()).not.toBe("Share one umbrella.");
  await examples.selectOption({ label: "Your rule: Share one umbrella." });
  expect(await editor(page).inputValue()).toBe("Share one umbrella.");
});

test("on a phone held sideways, a question opens at its heading", async () => {
  const page = await visit(await chrome.newContext({ viewport: { width: 568, height: 320 } }));
  await submit(page, seven);
  await see(page, "2 tries left");
  await page.getByRole("button", { name: `I disagree: ${mia}` }).click();
  await page.getByRole("dialog").waitFor();
  const shown = await page.evaluate(() => {
    const question = document.querySelector("dialog[open]")!;
    return { hidden: question.scrollHeight - question.clientHeight, scrolled: question.scrollTop };
  });
  expect(shown.hidden).toBeGreaterThan(0);
  expect(shown.scrolled).toBe(0);
});

test("on a small phone, a finish that fails says so on the screen and can be tried again", async () => {
  const page = await visitOnSmallPhone();
  await submit(page, seven);
  await see(page, "2 tries left");
  await page.route("**/api/tries", (route) => route.abort(), { times: 1 });
  await press(page, "Give up");
  await press(page, "Finish now");
  const message = page.getByText("Couldn’t confirm your result. Refresh to check your tries.");
  await message.waitFor();
  expect(await onScreen(message)).toBe(true);
  await press(page, "Give up");
  await press(page, "Finish now");
  await see(page, "Best score 7/10");
});

test("the second tap of a double tap can't press Finish now", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  const underFinger = await page.evaluate(() => {
    const button = (name: string) => [...document.querySelectorAll("button")].find(({ textContent }) => textContent === name)!;
    button("Give up").click();
    const { x, y } = button("Finish now").getBoundingClientRect();
    return document.elementFromPoint(x + 5, y + 20)?.tagName;
  });
  expect(underFinger).toBe("FORM");
  await press(page, "Finish now"); // It works a moment later.
  await see(page, "Best score 7/10");
});

test("an old tab shows the result after another tab has finished the puzzle", async () => {
  const guest = await chrome.newContext();
  const [old, current] = [await visit(guest), await visit(guest)];
  await submit(current, practice.winning.rule);
  await see(current, "Best score 10/10");
  await submit(old, seven);
  await see(old, "Best score 10/10");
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

test("a tab suspended before hydration does not restart the server’s midnight countdown", async () => {
  const page = await chrome.newPage();
  await page.addInitScript(() => {
    const elapsed = performance.now.bind(performance);
    performance.now = () => elapsed() + 26 * 60 * 60 * 1000;
  });
  await page.goto(site.origin, { waitUntil: "networkidle" });
  expect(await page.getByText("Today’s links have expired. Refresh for the new game.").count()).toBe(1);
});

test("a phone that sleeps through midnight says so when it wakes", async () => {
  const page = await visit();
  await page.clock.install();
  await page.reload({ waitUntil: "networkidle" });
  await page.clock.setSystemTime(new Date(Date.now() + 26 * 60 * 60 * 1000)); // Timers stand still during sleep.
  expect(await page.getByText("Today’s links have expired. Refresh for the new game.").count()).toBe(0);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await see(page, "Today’s links have expired. Refresh for the new game.");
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
