import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { measure, play, submit } from "../../tests/play.ts";
import { leaveInPlay, openPaidGame, runOut, simulateJudge, usage } from "../../tests/simulated-judge.ts";
import { holdQueries } from "../../tests/hold-queries.ts";
import { clearExpiredGames } from "./cleanup.ts";
import { openGame } from "./game.ts";
import { measurements } from "./measurements.ts";
import { transaction } from "./postgres.ts";
import { settle } from "./spending.ts";

const [five, seven, nine] = practice.examples.map(({ rule }) => rule);
const ten = practice.winning.rule;

let judge: Awaited<ReturnType<typeof simulateJudge>>;
beforeEach(async () => void (judge = await simulateJudge()));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const measuredDays = async () => (await measurements()).days;
/** `openGame` already says a guest is waiting while their request arrives. By now it has looked for a judgment and found none. */
const untilSomeoneWaits = () => vi.waitFor(async () => {
  const { rows } = await transaction((db) => db.query("select 1 from submissions where waiting_until is not null"));
  expect(rows).toHaveLength(1);
}, { timeout: 5000 });
const noon = new Date("2026-07-05T19:00:00Z");
/** The first moment the daily cleanup may delete a game played at noon. */
const cleanupTime = new Date("2026-07-06T08:00:00Z");

test("a changed rule after a miss is a revision, and submitting it again isn't", async () => {
  const { gameId } = await openPaidGame();
  const alex = randomUUID();
  for (const rule of [seven, nine, nine]) await submit(gameId, rule, alex);
  await submit(gameId, ten); // A first try with no miss leaves nothing to revise.
  await submit(gameId, five); // This player leaves after a miss.

  expect(await measuredDays()).toMatchObject([{
    players: 3, tries: 5,
    players_with_a_miss: 2, players_who_revised: 1, revisions: 1,
    finishes: 2, perfect_scores: 1,
  }]);
});

test("a day reads the same once the reset has deleted its games", async () => {
  vi.setSystemTime(noon);
  const { gameId } = await openPaidGame();
  const alex = randomUUID();
  for (const rule of [seven, nine]) await submit(gameId, rule, alex);
  const [open] = await measuredDays();
  expect(open).toMatchObject({ day: "2026-07-05", open: true, players: 1, revisions: 1 });

  vi.setSystemTime(cleanupTime);
  await transaction(clearExpiredGames);
  expect(await measuredDays()).toEqual([{ ...open, open: false }]);
});

test("making a link, copying it, opening it and playing because of it are counted apart", async () => {
  const { gameId } = await openPaidGame();
  const [alex, bea, cleo, dev] = Array.from({ length: 4 }, () => randomUUID());
  await submit(gameId, ten, alex);
  const createLink = async (share: "scores" | number) => (await (await play(gameId, alex, { share })).json()).resultId as string;
  const [scores, withRule] = [await createLink("scores"), await createLink(1)];
  await createLink("scores"); // The same choice gets the same link.
  for (let copy = 0; copy < 2; copy++) expect((await measure(alex, { copiedLink: scores })).status).toBe(204);
  // A copied link may never be sent, so on its own it says nothing about a friend.
  expect(await measuredDays()).toMatchObject([{ links: 2, copied_links: 1, arrivals: 0, resulting_games: 0 }]);

  const open = async (guest: string, viewResult: string) => expect((await play(gameId, guest, { viewResult })).status).toBe(200);
  await open(bea, scores);
  await open(bea, withRule);
  await submit(gameId, ten, bea);
  await open(bea, withRule); // The page asks again after a finish.
  await open(cleo, scores); // This friend looks and leaves.
  await submit(gameId, seven, dev);
  await open(dev, scores); // This one was already playing.
  await open(alex, scores); // The sender checks their own link.
  expect(await measuredDays()).toMatchObject([{ links: 2, copied_links: 1, arrivals: 2, resulting_games: 1 }]);
});

test("however many tries share a judgment, only the one it was read for is fresh", async () => {
  const { gameId } = await openPaidGame();
  const [alex, bea] = [randomUUID(), randomUUID()];
  const release = judge.holdAnswers();
  const first = submit(gameId, seven, alex);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  const second = submit(gameId, seven, bea);
  await untilSomeoneWaits();
  release();
  await Promise.all([first, second]);
  await submit(gameId, seven); // The judgment is already saved.
  await submit(gameId, seven, alex); // So is it for the player it was read for.

  expect(await measuredDays()).toMatchObject([{ judgments: 1, tries: 4, fresh_tries: 1, waited_tries: 1 }]);
});

test.runIf(process.env.TEST_DATABASE_URL)("a retry that scores before the first delivery can still leaves one fresh judgment", async () => {
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const action = { submissionId: randomUUID(), rule: seven };
  const release = judge.holdAnswers();
  const first = play(gameId, guest, action);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  // Queue the retry for this guest's lock ahead of the delivery that is paying for the reading.
  const gate = await holdQueries(`select pg_advisory_xact_lock(hashtext('${gameId}'), hashtext('${guest}'))`);
  const retry = play(gameId, guest, action);
  await gate.waitFor(1);
  release();
  await gate.waitFor(2);
  await gate.release();
  const replies = await Promise.all([first, retry]);
  expect(replies.map(({ status }) => status)).toEqual([200, 200]);
  expect(replies.map(({ headers }) => headers.has("X-New-Try"))).toEqual([false, true]); // The retry did score first.
  expect(await measuredDays()).toMatchObject([{ judgments: 1, tries: 1, fresh_tries: 1, waited_tries: 0 }]);
});

test("a score's time to appear counts once, and fresh judgments are timed apart from reused ones", async () => {
  vi.setSystemTime(noon);
  const { gameId } = await openPaidGame();
  const [alex, bea] = [randomUUID(), randomUUID()];
  const score = async (guest: string, rule: string) => {
    const submissionId = randomUUID();
    return { submissionId, status: (await play(gameId, guest, { submissionId, rule })).status };
  };
  const appeared = async (guest: string, { submissionId }: { submissionId: string }, feedbackMs: number) =>
    (await measure(guest, { submissionId, feedbackMs })).status;

  const fresh = await score(alex, seven);
  expect(await appeared(bea, fresh, 1)).toBe(404); // It isn't this guest's score.
  expect(await appeared(alex, fresh, 6500)).toBe(204);
  expect(await appeared(alex, fresh, 9000)).toBe(204); // A reload shows the same score again.
  expect(await appeared(alex, await score(alex, nine), 5800)).toBe(204);
  expect(await appeared(bea, await score(bea, seven), 140)).toBe(204);
  await score(bea, seven); // This page closed before it could say.

  judge.reply = () => Promise.reject(new Error("timed out"));
  const failed = await score(bea, ten);
  expect(failed.status).toBe(503);
  expect(await appeared(bea, failed, 60_000)).toBe(404); // No score appeared.

  expect(await measuredDays()).toMatchObject([{
    tries: 4, fresh_tries: 2, waited_tries: 0,
    fresh_feedback_ms: [5800, 6500], waited_feedback_ms: [], reused_feedback_ms: [140],
  }]);
});

test("a late score can still report its time until the day is cleaned up", async () => {
  vi.setSystemTime(new Date("2026-07-06T06:59:59Z"));
  const { gameId } = await openPaidGame();
  const { reply } = judge;
  judge.reply = (rule) => {
    vi.setSystemTime(new Date("2026-07-06T07:00:02Z"));
    return reply(rule);
  };
  const guest = randomUUID();
  const submissionId = randomUUID();
  expect(await (await play(gameId, guest, { submissionId, rule: seven })).json()).toEqual({ lateScore: 7 });
  expect((await measure(guest, { submissionId, feedbackMs: 3000 })).status).toBe(204);
  vi.setSystemTime(cleanupTime);
  await transaction(clearExpiredGames);
  expect((await measure(guest, { submissionId, feedbackMs: 3000 })).status).toBe(404);
  expect(await measuredDays()).toMatchObject([{ day: "2026-07-05", fresh_feedback_ms: [3000] }]);
});

test("two players told about one failed reading are two failures but one reading, and a retry is a second one", async () => {
  const { gameId } = await openPaidGame();
  const { reply } = judge;
  const timeout = Promise.withResolvers<void>();
  judge.reply = async () => {
    await timeout.promise;
    throw new Error("timed out");
  };
  const bea = randomUUID();
  const action = { submissionId: randomUUID(), rule: seven };
  const first = submit(gameId, seven);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  const waiting = play(gameId, bea, action);
  await untilSomeoneWaits();
  timeout.resolve();
  for (const failed of await Promise.all([first, waiting])) expect(failed.status).toBe(503);
  expect(await measuredDays()).toMatchObject([{ submissions: 2, tries: 0, failed_submissions: 2, judgments: 0, unused_readings: 1 }]);

  // The next answer is incomplete. The one after that scores.
  judge.reply = async (rule) => ({ ...await reply(rule), answer: { verdicts: [] } });
  expect((await play(gameId, bea, action)).status).toBe(503);
  judge.reply = reply;
  expect((await play(gameId, bea, action)).status).toBe(200);
  expect(judge.sent).toHaveLength(3);
  expect(await measuredDays()).toMatchObject([{
    submissions: 2, tries: 1, failed_submissions: 2, judgments: 1, unused_readings: 2, budget_refusals: 0, network_refusals: 0,
  }]);
});

test("a refusal for money or for the network's limit isn't a failed reading", async () => {
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  await submit(gameId, seven, guest);
  // This network has now used the rest of its 60 readings.
  await transaction((db) => db.query("update daily_calls set calls = 60"));
  const limited = { submissionId: randomUUID(), rule: nine };
  for (let press = 0; press < 3; press++) expect((await play(gameId, guest, limited)).status).toBe(429);

  await leaveInPlay(70_000); // Enough for one more reading at a time.
  const release = judge.holdAnswers();
  const elsewhere = "198.51.100.7";
  const running = submit(gameId, nine, randomUUID(), elsewhere);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(2));
  expect((await submit(gameId, five, randomUUID(), elsewhere)).status).toBe(503);
  release();
  expect((await running).status).toBe(200);
  await runOut();
  expect((await submit(gameId, five, randomUUID(), elsewhere)).status).toBe(503);

  // These never got as far as asking for a reading.
  expect((await submit(gameId, "Borrow one umbrella.")).status).toBe(400);
  await play(gameId, guest, { confirmGiveUp: true });
  expect((await submit(gameId, five, guest)).status).toBe(409);

  expect(await measuredDays()).toMatchObject([{
    submissions: 5, tries: 2, failed_submissions: 0, budget_refusals: 2, network_refusals: 1, judgments: 2, unused_readings: 0,
  }]);
});

test("a day costs what the ledger says, once, even if a bill arrives after the reset", async () => {
  vi.setSystemTime(noon);
  const { gameId } = await openPaidGame();
  await submit(gameId, ten);
  await submit(gameId, ten); // A second finished game reuses the judgment.
  await judge.fresh(practice as Parameters<typeof judge.fresh>[0], seven); // Testing has its own allowance.
  judge.reply = () => Promise.reject(new Error("timed out"));
  await submit(gameId, seven);
  const { rows: [bill] } = await transaction((db) => db.query<{ id: string }>("select id from paid_calls where charged is null"));
  expect(await measuredDays()).toMatchObject([{
    finishes: 2, judgments: 1, unused_readings: 1,
    cost: { calls: 2, charged: 15_000, unconfirmed: 1, held: 50_000 },
  }]);

  vi.setSystemTime(cleanupTime);
  await transaction(clearExpiredGames);
  await settle(bill.id, usage);
  expect(await measuredDays()).toMatchObject([{
    open: false, finishes: 2, judgments: 1, unused_readings: 1,
    cost: { calls: 2, charged: 30_000, unconfirmed: 0, held: 0 },
  }]);
});

test("each side of Pacific midnight pays for its own readings, and a day with no measurements still shows its cost", async () => {
  vi.setSystemTime(new Date("2026-11-02T07:59:59Z")); // The last second of the day the clocks go back.
  await submit((await openPaidGame()).gameId, seven);
  vi.setSystemTime(new Date("2026-11-02T08:00:01Z"));
  const { gameId } = await openPaidGame();
  for (const rule of [seven, nine]) await submit(gameId, rule);
  expect(await measuredDays()).toMatchObject([
    { day: "2026-11-01", cost: { calls: 1, charged: 15_000 } },
    { day: "2026-11-02", cost: { calls: 2, charged: 30_000 } },
  ]);
  expect((await measurements()).unmeasured).toEqual([]);

  vi.setSystemTime(new Date("2026-11-03T20:00:00Z"));
  await leaveInPlay(14_000_000);
  expect((await measurements()).unmeasured).toEqual([
    { day: "2026-11-03", calls: 1, charged: 955_000, unconfirmed: 0, held: 0 },
  ]);
});

test("a browser that scored on an earlier day is a returning player, even as a new guest", async () => {
  vi.setSystemTime(noon);
  const attempt = async (gameId: string, guest: string, lastPlayed?: string) => {
    const response = await play(gameId, guest, { submissionId: randomUUID(), rule: seven }, undefined, lastPlayed);
    expect(response.status).toBe(200);
    return response.cookies.get("airtight-last-played");
  };
  const { gameId: sunday } = await openPaidGame();
  const kept = await attempt(sunday, randomUUID());
  // The cookie holds a date and nothing else, and only the server can read it.
  expect(kept).toMatchObject({ value: "2026-07-05", httpOnly: true, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 });
  expect(await measuredDays()).toMatchObject([{ players: 1, returning_players: 0 }]);

  vi.setSystemTime(new Date("2026-07-06T19:00:00Z"));
  const { gameId: monday } = await openPaidGame();
  const guest = randomUUID(); // The guest cookie lasts 25 hours, so by now this browser may have a new ID.
  const renewed = await attempt(monday, guest, kept!.value);
  expect(renewed!.value).toBe("2026-07-06");
  await attempt(monday, guest, renewed!.value); // Their second try today.
  await attempt(monday, randomUUID());
  for (const unlikely of ["2026-07-06", "2026-07-07", "yesterday"]) await attempt(monday, randomUUID(), unlikely);
  expect(await measuredDays()).toMatchObject([
    { day: "2026-07-05", players: 1, returning_players: 0 }, { day: "2026-07-06", players: 5, returning_players: 1 },
  ]);
});

test("a late score belongs to the day it was submitted, so its player returns the next morning", async () => {
  vi.setSystemTime(new Date("2026-07-06T06:59:59Z"));
  const { gameId } = await openPaidGame();
  const { reply } = judge;
  judge.reply = (rule) => {
    vi.setSystemTime(new Date("2026-07-06T07:00:02Z"));
    return reply(rule);
  };
  const late = await submit(gameId, seven);
  expect(await late.json()).toEqual({ lateScore: 7 });
  expect(late.cookies.get("airtight-last-played")!.value).toBe("2026-07-05");
});

test("every day is a rehearsal unless real players were expected when its game opened", async () => {
  vi.setSystemTime(noon);
  await openPaidGame();
  vi.stubEnv("AIRTIGHT_REAL_PLAYERS", "1");
  await openGame(); // Too late for today. Someone has rehearsed in it.
  expect(await measuredDays()).toMatchObject([{ rehearsal: true, judge_version: "simulated-v1" }]);

  vi.setSystemTime(new Date("2026-07-06T19:00:00Z"));
  await openGame();
  vi.stubEnv("AIRTIGHT_REAL_PLAYERS", "");
  await openGame();
  expect(await measuredDays()).toMatchObject([
    { day: "2026-07-05", open: false, rehearsal: true, judge_version: "simulated-v1" },
    { day: "2026-07-06", open: true, rehearsal: false, judge_version: "fixed-v1" },
  ]);
});

test("days that an earlier version saved or opened aren't passed off as days without failures", async () => {
  vi.setSystemTime(noon);
  const { gameId } = await openPaidGame();
  await submit(gameId, seven);
  // An upgrade leaves the new columns empty in the rows it finds.
  await transaction(async (db) => {
    await db.query("update daily_games set rehearsal = null");
    await db.query(
      `insert into daily_totals (day, players, submissions, tries, finishes, links, judgments, timed_judgments, reading_ms)
       values ('2026-07-04', 4, 9, 8, 3, 1, 6, 6, 39000)`,
    );
  });
  const unmeasured = [{ day: "2026-07-05", calls: 1, charged: 15_000, unconfirmed: 0, held: 0 }];
  expect(await measurements()).toEqual({ days: [], unmeasured });
  vi.setSystemTime(cleanupTime);
  await transaction(clearExpiredGames);
  expect(await measurements()).toEqual({ days: [], unmeasured });
});

test("a score reaches its player even if nothing can be noted about it", async ({ onTestFinished }) => {
  vi.setSystemTime(noon);
  const { gameId } = await openPaidGame();
  const run = (sql: string) => transaction((db) => db.query(sql));
  await run("create function refuse_note() returns trigger language plpgsql as $$ begin raise exception 'Disk full'; end $$");
  onTestFinished(async () => void await run("drop function refuse_note() cascade"));
  await run("create trigger refuse_note before update on scored_tries for each row execute function refuse_note()");
  await run("create trigger refuse_note before update of refusals on submissions for each row execute function refuse_note()");

  const scored = await play(gameId, randomUUID(), { submissionId: randomUUID(), rule: seven }, undefined, "2026-07-04");
  expect(scored.status).toBe(200);
  expect(await scored.json()).toMatchObject({ triesLeft: 2, history: [{ score: 7 }] });
  await runOut();
  const refused = await submit(gameId, nine);
  expect(refused.status).toBe(503);
  expect(await refused.json()).toEqual({ error: expect.stringContaining("spent its budget") });
});

test.runIf(process.env.TEST_DATABASE_URL)("measurements read while the cleanup runs still count the day once", async () => {
  vi.setSystemTime(noon);
  const { gameId } = await openPaidGame();
  await submit(gameId, ten);
  vi.setSystemTime(cleanupTime);
  const gate = await holdQueries("lock table paid_calls in access exclusive mode");
  const reading = measuredDays();
  await gate.waitFor(1); // It has listed the days and is about to add up what they cost.
  await transaction(clearExpiredGames);
  await gate.release();
  expect(await reading).toMatchObject([{ day: "2026-07-05", players: 1, finishes: 1, cost: { calls: 1 } }]);
});
