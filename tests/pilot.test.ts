import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { expect, onTestFinished, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { choice, editor, link, open, press, see, submit } from "../scripts/player.ts";
import { findSecrets } from "../scripts/puzzle-secrets.ts";
import { puzzleSchema } from "../src/game/puzzle.ts";
import { MAX_CHARACTERS } from "../src/game/rule.ts";
import { waitingReports } from "../src/reports/reports.ts";
import { pacificDay } from "../src/server/daily.ts";
import { openGame } from "../src/server/game.ts";
import { judgeInput } from "../src/server/judge.ts";
import { readingBound } from "../src/server/openai.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft } from "../src/server/spending.ts";
import "./database.ts";
import { startLiveSite } from "./live-site.ts";
import { measure, play } from "./play.ts";
import { leaveInPlay } from "./simulated-judge.ts";

// Rehearses the pilot on the deployed files, with real Postgres, Chrome and simulated OpenAI replies.
const puzzle = puzzleSchema.parse(practice);

/** Guests and links are only ever named by these. */
async function savedIds() {
  const { rows } = await transaction((db) => db.query<{ id: string }>("select guest_id::text as id from submissions union select id::text from shared_results"));
  return rows.map(({ id }) => id);
}

/** Leaves a game from two days ago that the cleanup hasn't reached, with a timed score and paid calls from two networks. */
async function playEarlier() {
  vi.setSystemTime(Date.now() - 48 * 60 * 60 * 1000);
  try {
    const [guest, submissionId] = [randomUUID(), randomUUID()];
    const { gameId } = await openGame();
    expect((await play(gameId, guest, { submissionId, rule: puzzle.examples[0].rule })).status).toBe(200);
    expect((await measure(guest, { submissionId, feedbackMs: 900 })).status).toBe(204);
    await transaction((db) => db.query("insert into daily_calls (day, network, calls) values ($1, 'one', 1), ($1, 'two', 1)", [pacificDay()]));
  } finally {
    vi.useRealTimers();
  }
}

/** Runs `npm run check:pilot` against a site here. */
const checkPilot = (origin: string, ...args: string[]) => new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) => {
  const env = { ...process.env, PILOT_URL: origin };
  execFile(process.execPath, ["scripts/check-pilot.ts", ...args], { env }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
});

test.runIf(process.env.TEST_DATABASE_URL)("the hosted check catches a judge error and forged addresses get only one local limit", async () => {
  const live = await startLiveSite();
  await playEarlier();
  expect(await checkPilot(live.origin)).toMatchObject({ code: 0, stdout: expect.stringMatching(/\nPlan only\. No calls made\.\n$/), stderr: "" });
  expect(await budgetLeft("play")).toBe(15_000_000);

  const { code, stdout, stderr } = await checkPilot(live.origin, "--paid");
  // The simulated judge scores 7/10. The local server must ignore the addresses visitors make up.
  expect(stderr).toBe("Rules that should all score 5 scored 7, 7, 7 and 7, 7, so the judge misread a case.\n");
  const counts = await transaction((db) => db.query("select calls from daily_calls where day = $1", [pacificDay()]));
  expect(counts.rows).toEqual([{ calls: 3 }]);
  expect(code).toBe(1);
  expect(await budgetLeft("play")).toBe(15_000_000 - 3 * 4400);
  expect(await waitingReports()).toHaveLength(0); // Nobody has to review the check's own disagreement.

  const ids = await savedIds();
  expect(ids).toHaveLength(3); // Two guests and a link.
  const word = stdout.match(/Look for (\w+) in the host's logs and traces/)![1];
  expect([word, "practice-server-key", ...ids].filter(live.wasLogged)).toEqual([]);
  expect(findSecrets(puzzle, live.logs())).toEqual([]);
}, 90_000);

test.runIf(process.env.TEST_DATABASE_URL)("OpenAI fails, the last affordable reading outlives the day, and nobody loses a try, a score or a cent", async () => {
  const live = await startLiveSite();
  const chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 });
  onTestFinished(() => chrome.close());
  const visit = async (url = live.origin) => open(await chrome.newContext(), url);
  const bills = async () => {
    const { rows } = await transaction((db) => db.query<{ charged: number | null }>("select charged::float8 from paid_calls order by reserved_at"));
    return rows.map(({ charged }) => charged);
  };
  const [first, last, extra] = ["Take a single umbrella.", "Take one umbrella and keep it dry.", "Take just one umbrella. No gifts or sales."];

  await live.control({ now: "2026-07-15T23:50:00-07:00", openAI: "fail" });
  const alex = await visit();
  await alex.clock.install();
  await alex.reload({ waitUntil: "networkidle" });
  await submit(alex, first);
  await see(alex, "This rule couldn't be scored. No try used.");
  await see(alex, "3 tries left");
  await live.control({ openAI: "answer" });
  await press(alex, "Retry submission");
  await see(alex, "2 tries left");
  expect(await bills()).toEqual([null, 4400]); // Nobody knows what the failed call cost, so its whole reservation stays.

  const bea = await visit();
  await submit(bea, first);
  await see(bea, "2 tries left");
  await press(bea, "Give up");
  await press(bea, "Finish now");
  await choice(bea).selectOption({ label: "Include rule from try 1" });
  await press(bea, "Create link");
  const shared = await link(bea).inputValue();
  const friend = await open(alex.context(), shared);
  await friend.clock.install();
  await friend.reload({ waitUntil: "networkidle" });
  await see(friend, "Finish today’s puzzle to see your friend’s rule.");

  // Leaves enough for one more reading, even of the longest rule.
  const oneReading = readingBound("gpt-6.1-terra", judgeInput(puzzle, "\u{20000}".repeat(MAX_CHARACTERS)));
  await leaveInPlay(oneReading, new Date("2026-07-13T23:50:00-07:00"));
  await live.control({ openAI: "hold" });
  await submit(alex, last);
  await expect.poll(async () => (await bills()).length).toBe(4);
  const cleo = await visit();
  await submit(cleo, extra);
  await see(cleo, "Airtight can't pay for another reading until the current ones end. No try used. Try again in a minute.");

  await live.control({ now: "2026-07-16T00:00:05-07:00" });
  for (const tab of [alex, friend]) await tab.clock.fastForward("11:00");
  await see(friend, "Today’s links have expired. Refresh for the new game.");
  await live.control({ openAI: "answer" });
  await see(alex, "Yesterday’s score was 7/10.");
  const ids = await savedIds();
  expect(ids).toHaveLength(4); // Three guests and a link.
  expect(await budgetLeft("play")).toBe(oneReading - 4400); // It was charged once, after midnight.

  // A new day brings a new game but no new money.
  await alex.getByRole("link", { name: "Play today’s puzzle" }).click();
  await alex.getByText("You can still explore today’s puzzle in the demo.").waitFor();
  expect(await editor(alex).count()).toBe(0);
  await press(alex, "Reveal a 10/10 example");
  await see(alex, practice.winning.rule);
  await see(await visit(shared), "This result is unavailable. Links expire at midnight Pacific time.");
  expect(await budgetLeft("play")).toBe(oneReading - 4400);

  expect([first, last, extra, "practice-server-key", ...ids].filter(live.wasLogged)).toEqual([]);
  expect(findSecrets(puzzle, live.logs())).toEqual([]);
}, 90_000);
