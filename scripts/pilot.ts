import { deepEqual, equal } from "node:assert/strict";
import { randomInt } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Browser, BrowserContext, Page } from "playwright-core";
import { deleteReport, waitingReports } from "../src/reports/reports.ts";
import { dailyGame } from "../src/server/daily.ts";
import { measurements } from "../src/server/measurements.ts";
import { transaction } from "../src/server/postgres.ts";
import { CALL_ENDS_WITHIN_MS } from "../src/server/spending.ts";
import { choice, editor, link, press, see, submit } from "./player.ts";
import { findSecrets } from "./puzzle-secrets.ts";

const READING = { timeout: CALL_ENDS_WITHIN_MS };
const ANYTHING_ELSE_MS = 20_000; // Enough for a sleeping host and database to start.

/** How many new rules the two players have read. Everything else they do is free. */
export const PAID_CALLS = 3;

/**
 * Plays today's game as Alex and Bea, two guests who share nothing but a link, and stops at the first thing that's wrong.
 * It needs the site's own database in DATABASE_URL to see what each step saved and cost.
 */
export async function playPilot(chrome: Browser, origin: string, done: (step: string) => void = () => {}) {
  // Each rule allows or bans everything, so it should score 5/10 on any puzzle. The code makes this run's words easy to search for.
  const code = String.fromCharCode(...Array.from({ length: 12 }, () => randomInt(97, 123)));
  const [everything, nothing, ...lastRules] = [
    "Anyone may do anything.", "Nobody may do anything.", "Let everyone do whatever they want.", "Every action is banned.",
  ].map((rule) => `${rule} Reference ${code}.`);

  const [callsBefore, networksBefore, dayBefore] = [await paidCalls(), await networks(), await today()];
  const costs = async (calls: number, why: string) => equal(await paidCalls() - callsBefore, calls, why);
  const guests: BrowserContext[] = [];
  try {
    const newGuest = async () => {
      const guest = await chrome.newContext();
      guest.setDefaultTimeout(ANYTHING_ELSE_MS);
      guests.push(guest);
      return guest;
    };
    const received: Promise<string>[] = [];
    const [alex, bea] = await Promise.all([newGuest(), newGuest()].map(async (guest) => open(await guest, origin, received)));
    for (const page of [alex, bea]) {
      equal(page.url(), `${origin}/`, "The link led somewhere else, such as a login page.");
      await see(page, "3 tries left");
      await page.getByText(/OpenAI reads your rule/).waitFor();
    }
    const game = (await transaction((db) => dailyGame(db)))!;
    equal(game.judgeVersion, "gpt-6.1-terra-v1", "Today's judge isn't the one the comparison picked.");
    equal(game.rehearsal, true, "Real players have the link today, and this would count as play.");
    const keys = [process.env.OPENAI_API_KEY, process.env.DATABASE_URL].filter((key) => !!key) as string[];
    const texts = await Promise.all(received);
    deepEqual(texts.flatMap((text) => findSecrets(game.pack, text)), [], "The page gave away part of the puzzle.");
    equal(keys.some((key) => texts.some((text) => text.includes(key))), false, "The page gave away a server key.");
    done(`Anyone with the link can play. ${game.judgeVersion} judges today's game, and nothing sealed reached the browser.`);

    await changeNetwork(alex, bea);
    await Promise.all([alex, bea].map((page) => editor(page).fill(everything)));
    await Promise.all([alex, bea].map((page) => press(page, "Submit rule")));
    await Promise.all([alex, bea].map((page) => see(page, "2 tries left", READING)));
    const [[score], beas] = await Promise.all([alex, bea].map(scoresOn));
    deepEqual(beas, [score], "The same rule scored differently for two players.");
    await costs(1, "Two players who submitted the same rule at once should share one paid call.");
    done(`Both submitted the same new rule at once. One paid call scored it ${score}/10 for both.`);

    await changeNetwork(alex);
    await submit(alex, nothing);
    await until(async () => await paidCalls() - callsBefore === 2); // The server has accepted it.
    await alex.reload({ waitUntil: "networkidle" });
    await see(alex, "1 try left", READING);
    await costs(2, "A reload shouldn't have the rule read again.");
    done("Alex reloaded during the next reading. The score appeared without another submission.");

    await bea.route("**/api/tries", async (route) => {
      await route.fetch(); // The server scores it, but the reply never arrives.
      await route.abort();
    }, { times: 1 });
    await submit(bea, everything);
    await press(bea, "Retry submission");
    await see(bea, "1 try left");
    deepEqual(await scoresOn(bea), [score, score]);
    await costs(2, "Repeating a rule or retrying a lost reply shouldn't be paid for.");
    done("Bea repeated their rule and the reply got lost. A retry brought back a tie for one try and no charge.");

    await press(bea, "Give up");
    await see(bea, `Finish with ${score}/10?`);
    await press(bea, "Cancel");
    await bea.getByRole("dialog").waitFor({ state: "hidden" });
    await see(bea, "1 try left");
    await press(bea, "Give up");
    await press(bea, "Finish now");
    await see(bea, `Best score ${score}/10`);
    equal(await bea.locator(".cases li").count(), 10);
    done("Bea canceled giving up and kept their try. Then they confirmed, and saw all ten cases.");

    deepEqual(await choice(bea).getByRole("option").allTextContents(), ["Scores only", "Include rule from try 1", "Include rule from try 2"]);
    await choice(bea).selectOption({ label: "Include rule from try 2" });
    await press(bea, "Create link");
    const shared = await link(bea).inputValue();
    const otherTab = await open(alex.context(), shared);
    const friend = otherTab.getByRole("region", { name: "Friend’s result" });
    await friend.getByText("Finish today’s puzzle to see your friend’s rule.").waitFor();
    equal((await friend.innerText()).includes(code), false, "Alex saw Bea's rule before finishing.");
    done("Alex opened Bea's link with a try left. It showed the scores and kept the rule back.");

    const tabs = [alex, otherTab];
    await changeNetwork(...tabs);
    await Promise.all(tabs.map((tab, i) => editor(tab).fill(lastRules[i])));
    await Promise.all(tabs.map((tab) => press(tab, "Submit rule")));
    const scored = (tab: Page) => tab.getByText(/^Best score \d+\/10$/);
    await Promise.all(tabs.map((tab) => scored(tab).or(tab.getByText("You've finished today's puzzle.", { exact: true })).waitFor(READING)));
    equal((await Promise.all(tabs.map((tab) => scored(tab).isVisible()))).filter(Boolean).length, 1, "Only one tab should get the last try.");
    await costs(3, "The tab that lost the last try shouldn't be charged.");
    await otherTab.reload({ waitUntil: "networkidle" });
    await friend.getByText(everything, { exact: true }).waitFor();
    const alexs = await scoresOn(otherTab);
    equal(alexs.length, 3);
    done("Alex raced two tabs for the last try. One scored, the other paid nothing, and Bea's rule appeared.");

    const cases = otherTab.locator(".cases li");
    await cases.first().getByRole("button", { name: /^I disagree/ }).click();
    await press(otherTab, "Send report");
    await cases.first().getByText("Reported", { exact: true }).waitFor();
    deepEqual(await scoresOn(otherTab), alexs);
    const reports = (await waitingReports()).filter(({ rule }) => rule.includes(code));
    equal(reports.length, 1, "Only the disagreement should have kept a rule for review.");
    await deleteReport(reports[0].id);
    done("Alex disagreed with one verdict and kept their scores. That made the only report, now deleted.");

    await until(async () => timed(await today()) - timed(dayBefore) === 5);
    const day = (await today())!;
    equal(day.tries - (dayBefore?.tries ?? 0), 5);
    equal(day.cost.calls, day.judgments + day.unused_readings, "The ledger and the game disagree about paid calls.");
    done("All five scores were timed, and the ledger matches the readings.");

    return {
      scores: { alex: alexs, bea: await scoresOn(bea) },
      /** How many networks these calls added to the day's limits. Each call claimed to come from a new one. */
      networks: await networks() - networksBefore,
      /** The word in every rule. */
      code,
    };
  } finally {
    await Promise.all(guests.map((guest) => guest.close()));
  }
}

/** Opens a page and waits until React answers clicks and typing. */
async function open(guest: BrowserContext, url: string, received?: Promise<string>[]) {
  const page = await guest.newPage();
  if (received) page.on("response", (response) => received.push(response.text().catch(() => "")));
  await page.goto(url, { waitUntil: "networkidle" });
  return page;
}

/** Makes up a network address, as someone trying to get around the daily limit would. */
function changeNetwork(...pages: Page[]) {
  const address = `198.18.${randomInt(256)}.${randomInt(256)}`; // Reserved for tests, so it's nobody's.
  return Promise.all(pages.map((page) => page.setExtraHTTPHeaders({ "x-forwarded-for": address })));
}

const scoresOn = async (page: Page) => (await page.locator(".points").allTextContents()).map((points) => parseInt(points));

async function until(isTrue: () => Promise<boolean>) {
  const deadline = Date.now() + ANYTHING_ELSE_MS;
  while (!await isTrue()) {
    if (Date.now() > deadline) throw new Error("The database didn't catch up in time.");
    await sleep(100);
  }
}

async function count(from: string) {
  const { rows: [{ count }] } = await transaction((db) => db.query<{ count: number }>(`select count(*)::int as count from ${from}`));
  return count;
}
const paidCalls = () => count("paid_calls where allowance = 'play'");
const networks = () => count("daily_calls");

const today = async () => (await measurements()).days.find(({ open }) => open);
const timed = (day: Awaited<ReturnType<typeof today>>) => day
  ? [day.fresh_feedback_ms, day.waited_feedback_ms, day.reused_feedback_ms, day.retried_feedback_ms].flat().length : 0;
