import { deepEqual, equal } from "node:assert/strict";
import { randomInt } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Browser, BrowserContext, Page } from "playwright-core";
import { deleteReport, waitingReports } from "../src/reports/reports.ts";
import { dailyGame, pacificDay } from "../src/server/daily.ts";
import { feedbackTimes, measurements } from "../src/server/measurements.ts";
import { transaction } from "../src/server/postgres.ts";
import { CALL_ENDS_WITHIN_MS } from "../src/server/spending.ts";
import { choice, editor, link, open, press, report, see, submit } from "./player.ts";
import { findLabeled, puzzleSecrets } from "./puzzle-secrets.ts";

const READING = { timeout: CALL_ENDS_WITHIN_MS };
/**
 * Enough for a sleeping host and database to start. It also outlasts a connection that dies without a word: Windows takes
 * 19 seconds to give up on one, and then Chrome sends the request again by itself.
 */
const ANYTHING_ELSE_MS = 45_000;

/** The model that the comparison picked to judge new days. */
export const MODEL = "gpt-6.1-terra";
/** How many new rules the two players have read. Everything else they do is free. */
export const PAID_CALLS = 3;

/**
 * Plays today's game as Alex and Bea, two guests who share nothing but a link, and stops at the first thing that's wrong.
 * It needs the site's own database in DATABASE_URL to see what each step saved and cost.
 */
export async function playPilot(chrome: Browser, origin: string, done: (step: string) => void) {
  // Each rule allows or bans everything, so it should score 5/10 on any puzzle. The word makes this run's rules easy to search for.
  const word = String.fromCharCode(...Array.from({ length: 12 }, () => randomInt(97, 123)));
  const [everything, nothing, ...lastRules] = [
    "Anyone may do anything.", "Nobody may do anything.", "Let everyone do whatever they want.", "Every action is banned.",
  ].map((rule) => `${rule} Reference ${word}.`);

  const [callsBefore, networksBefore, dayBefore] = [await paidCalls(), await networks(), await today()];
  const expectPaidCalls = async (calls: number, why: string) => equal(await paidCalls() - callsBefore, calls, why);
  const reports = async () => (await waitingReports()).filter(({ rule }) => rule.includes(word));
  const replies = new Map<BrowserContext, Promise<string>[]>();
  try {
    const visit = async () => {
      const guest = await chrome.newContext();
      const texts: Promise<string>[] = [];
      replies.set(guest, texts);
      guest.setDefaultTimeout(ANYTHING_ELSE_MS);
      // Routing disables Chrome's cache. A cached font on reload has no response body to check.
      await guest.route("**/*.woff2*", (route) => route.continue());
      guest.on("response", (response) => {
        const text = response.text();
        text.catch(() => {}); // An unreadable reply only matters once it's searched.
        texts.push(text);
      });
      return open(guest, origin);
    };
    const [alex, bea] = await Promise.all([visit(), visit()]);
    for (const page of [alex, bea]) {
      equal(page.url(), `${origin}/`, "The link led somewhere else, such as a login page.");
      await see(page, "3 tries left");
      await page.getByText(/OpenAI reads your rule/).waitFor();
    }
    const game = (await transaction((db) => dailyGame(db)))!;
    equal(game.judgeVersion, `${MODEL}-v1`, "Today's judge isn't the one the comparison picked.");
    equal(game.rehearsal, true, "Real players have the link today, and this would count as play.");
    const secrets = [...puzzleSecrets(game.pack), ...["OPENAI_API_KEY", "DATABASE_URL"].flatMap((label) => {
      const text = process.env[label];
      return text ? [{ label, text }] : [];
    })];
    /** A page may show the cases a rule got wrong, and all ten after the finish. Nothing else private may even be sent. */
    const checkReplies = async (page: Page) => {
      const shown = findLabeled((await page.locator("main").textContent())!, secrets);
      const sent = findLabeled((await Promise.all(replies.get(page.context())!)).join("\n"), secrets);
      const hidden = sent.filter((label) => !shown.includes(label));
      equal(hidden.length, 0, `The server sent something private that the page doesn't show: ${hidden.join(", ")}`);
    };
    await Promise.all([alex, bea].map(checkReplies));
    done(`Anyone with the link can play. ${game.judgeVersion} judges today's game, and nothing sealed reached the browser.`);

    await changeNetwork(alex, bea);
    await Promise.all([alex, bea].map((page) => editor(page).fill(everything)));
    await Promise.all([alex, bea].map((page) => press(page, "Submit rule")));
    await Promise.all([alex, bea].map((page) => see(page, "2 tries left", READING)));
    const [[score], beas] = await Promise.all([alex, bea].map(scoresOn));
    deepEqual(beas, [score], "The same rule scored differently for two players.");
    await expectPaidCalls(1, "Two players who submitted the same rule at once should share one paid call.");
    done(`Both submitted the same new rule at once. One paid call scored it ${score}/10 for both.`);

    await changeNetwork(alex);
    await submit(alex, nothing);
    await until(async () => await paidCalls() - callsBefore === 2, "The server didn't have the next rule read.");
    await alex.reload({ waitUntil: "networkidle" });
    await see(alex, "1 try left", READING);
    await expectPaidCalls(2, "A reload shouldn't have the rule read again.");
    done("Alex reloaded during the next reading. The score appeared without another submission.");

    await bea.route("**/api/tries", async (route) => {
      await route.fetch(); // The server scores it, but the reply never arrives.
      await route.abort();
    }, { times: 1 });
    await submit(bea, nothing);
    await press(bea, "Retry submission");
    await see(bea, "1 try left");
    deepEqual(await scoresOn(bea), [score, score], "Both rules should score the same for both players.");
    await expectPaidCalls(2, "A rule that was already read or a retry of a lost reply shouldn't be paid for.");
    done("Bea submitted Alex's rule too and the reply got lost. A retry brought back a tie for one try and no charge.");

    await Promise.all([alex, bea].map(checkReplies));
    done("Every reply held only what the page shows: the cases a rule got wrong.");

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
    const [result, otherTab] = await Promise.all([
      alex.context().waitForEvent("response", (response) => !!response.request().postData()?.includes("viewResult")),
      open(alex.context(), shared),
    ]);
    const friend = otherTab.getByRole("region", { name: "Friend’s result" });
    await friend.getByText("Finish today’s puzzle to see your friend’s rule.").waitFor();
    equal((await result.text()).includes(word), false, "The server sent Alex Bea's rule before they finished.");
    done("Alex opened Bea's link with a try left. The server sent the scores and kept the rule back.");

    const tabs = [alex, otherTab];
    await changeNetwork(...tabs);
    await Promise.all(tabs.map((tab, i) => editor(tab).fill(lastRules[i])));
    const statuses = await Promise.all(tabs.map(async (tab) => {
      const [reply] = await Promise.all([
        tab.waitForResponse((response) => !!response.request().postData()?.includes('"rule":'), READING),
        press(tab, "Submit rule"),
      ]);
      return reply.status();
    }));
    deepEqual(statuses.sort(), [200, 409], "Only one tab should get the last try.");
    await Promise.all(tabs.map((tab) => tab.getByText(/^Best score \d+\/10$/).waitFor())); // The tab that lost shows the result too.
    await expectPaidCalls(3, "The tab that lost the last try shouldn't be charged.");
    await otherTab.reload({ waitUntil: "networkidle" });
    await friend.getByText(nothing, { exact: true }).waitFor();
    const alexs = await scoresOn(otherTab);
    equal(alexs.length, 3);
    done("Alex raced two tabs for the last try. One scored, the other paid nothing, and Bea's rule appeared.");

    await report(otherTab, otherTab.locator(".cases li").first());
    deepEqual(await scoresOn(otherTab), alexs);
    equal((await reports()).length, 1, "Only the disagreement should have kept a rule for review.");
    done("Alex disagreed with one verdict and kept their scores. That made the only report, which gets deleted now.");

    await until(async () => timed(await today()) - timed(dayBefore) === 5, "Some scores were never timed.");
    const day = (await today())!;
    equal(day.tries - (dayBefore?.tries ?? 0), 5);
    equal(day.cost.calls, day.judgments + day.unused_readings, "The ledger and the game disagree about paid calls.");
    done("All five scores were timed, and the ledger matches the readings.");

    return {
      scores: { alex: alexs, bea: await scoresOn(bea) },
      /** How many networks these calls added to the day's limits. Each call claimed to come from a new one. */
      networks: await networks() - networksBefore,
      word,
    };
  } finally {
    await Promise.all([...replies.keys()].map((guest) => guest.close()));
    for (const { id } of await reports()) await deleteReport(id);
  }
}

/** Makes up a network address, as someone trying to get around the daily limit would. */
function changeNetwork(...pages: Page[]) {
  const address = `198.18.${randomInt(256)}.${randomInt(256)}`; // Reserved for tests, so it's nobody's.
  const headers = { "x-forwarded-for": address, "x-vercel-forwarded-for": address };
  return Promise.all(pages.map((page) => page.setExtraHTTPHeaders(headers)));
}

const scoresOn = async (page: Page) => (await page.locator(".points").allTextContents()).map((points) => parseInt(points));

async function until(isTrue: () => Promise<boolean>, otherwise: string) {
  const deadline = Date.now() + ANYTHING_ELSE_MS;
  while (!await isTrue()) {
    if (Date.now() > deadline) throw new Error(otherwise);
    await sleep(100);
  }
}

async function count(from: string, ...values: unknown[]) {
  const { rows: [{ count }] } = await transaction((db) => db.query<{ count: number }>(`select count(*)::int as count from ${from}`, values));
  return count;
}
const paidCalls = () => count("paid_calls where allowance = 'play'");
const networks = () => count("daily_calls where day = $1", pacificDay());

/** An earlier day can still be saved too, until the cleanup. */
const today = async () => (await measurements()).days.find(({ day }) => day === pacificDay());
const timed = (day: Awaited<ReturnType<typeof today>>) => day ? feedbackTimes(day).length : 0;
