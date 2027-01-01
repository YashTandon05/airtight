import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { inspect } from "node:util";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../../../src/game/puzzle.ts";
import { openGame } from "../../../src/server/game.ts";
import { judges, paidJudge } from "../../../src/server/judge.ts";
import { measurements } from "../../../src/server/measurements.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { budgetLeft } from "../../../src/server/spending.ts";
import { holdQueries } from "../../../tests/hold-queries.ts";
import { pick, play, submit } from "../../../tests/play.ts";
import { openReview } from "../../../tests/review.ts";
import { leaveInPlay, openPaidGame, runOut, simulateJudge, timeOut, untilWaiting, usage } from "../../../tests/simulated-judge.ts";
import { verdictsFor } from "../../../tests/openai-response.ts";

const [, seven, nine, , , eight] = practice.examples.map(({ rule }) => rule);

let judge: Awaited<ReturnType<typeof simulateJudge>>;
beforeEach(async () => void (judge = await simulateJudge()));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("a new rule is read once and charged to play, even when it's submitted again with a space after it", async () => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const first = await submit(gameId, eight, guest);
  expect(first.status).toBe(200);
  expect(await first.json()).toMatchObject({ triesLeft: 2, history: [{ score: 8, rule: eight }] });
  const repeat = await submit(gameId, `${eight} `, guest);
  expect(await repeat.json()).toMatchObject({ triesLeft: 1, history: [{ score: 8 }, { score: 8, rule: eight }] });
  expect(judge.sent).toHaveLength(1);
  expect(await budgetLeft("play")).toBe(14_985_000);
});

test("fresh checks send the same blind request as play, bypass the saved judgment and charge only testing", async () => {
  const { gameId } = await openPaidGame();
  await submit(gameId, eight);
  const pack = puzzleSchema.parse(practice);
  judge.reply = () => ({ answer: { verdicts: verdictsFor(nine) }, usage });
  for (let run = 0; run < 2; run++) {
    expect(await judge.fresh(pack, eight)).toMatchObject({
      status: "settled", reply: { answer: { verdicts: verdictsFor(nine) } },
    });
  }
  expect(await (await submit(gameId, eight)).json()).toMatchObject({ history: [{ score: 8 }] });
  expect(judge.sent).toEqual([judge.sent[0], judge.sent[0], judge.sent[0]]);
  expect(JSON.parse(judge.sent[0].input)).toEqual({
    instructions: expect.stringContaining("everyday"),
    setting: practice.setting,
    rule: eight,
    cases: practice.cases.map(({ id, situation }) => ({ id, situation })),
  });
  expect(await budgetLeft("testing")).toBe(4_970_000);
  expect(await budgetLeft("play")).toBe(14_985_000);
});

const failures: [string, () => unknown, { sent: number; budget: number }][] = [
  // Two readings at 1.5¢ each.
  ["returns nine verdicts", () => { judge.reply = (rule) => ({ answer: { verdicts: verdictsFor(rule).slice(0, 9) }, usage }); },
    { sent: 2, budget: 14_970_000 }],
  // One reading at 1.5¢ and 5¢ held for a bill nobody has seen.
  ["times out", () => { judge.reply = () => Promise.reject(new Error("timed out")); }, { sent: 2, budget: 14_935_000 }],
  ["can't be afforded", runOut, { sent: 1, budget: 49_999 }],
];

test.each(failures)("a judge that %s after 8/10 leaves 8/10 and two tries, and the player can give up", async (_, fail, { sent, budget }) => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const before = await (await submit(gameId, eight, guest)).json();
  expect(before).toMatchObject({ triesLeft: 2, history: [{ score: 8 }] });

  await fail();
  const refused = await submit(gameId, nine, guest);
  expect(refused.status).toBe(503);
  expect(await refused.json()).toEqual({ error: expect.stringContaining("No try used.") });
  expect((await openGame(guest)).progress).toEqual(before);
  expect(judge.sent).toHaveLength(sent);
  expect(await budgetLeft("play")).toBe(budget);

  const finished = await (await play(gameId, guest, { confirmGiveUp: true })).json();
  expect(finished).toMatchObject({ triesLeft: 0, history: before.history, finish: { bestIndex: 0 } });
  expect(finished.finish.cases).toHaveLength(10);
});

test("judge preparation and provider errors keep quoted wording out of responses, logs and traces", async ({ onTestFinished }) => {
  const { gameId } = await openPaidGame();
  const logs: unknown[] = [];
  for (const method of ["log", "info", "debug", "warn", "error", "trace"] as const) {
    const spy = vi.spyOn(console, method).mockImplementation((...args) => { logs.push(args); });
    onTestFinished(() => spy.mockRestore());
  }
  const wording = "Carry the mauve umbrella.";
  judge.reply = () => { throw new Error(`The provider quoted “${wording}” in the saffron explanation.`); };
  const failed = await submit(gameId, wording);
  expect(failed.status).toBe(503);
  judges["simulated-v1"] = paidJudge(
    { prices: { simulated: { input: 10, output: 10 } }, send: async () => ({ usage }) },
    ({ rule }) => {
      if (rule === wording) throw new Error(`Cannot prepare ${rule}`, { cause: "saffron explanation" });
      return { model: "simulated", input: rule, maxOutputTokens: 1000 };
    },
  );
  const refused = await submit(gameId, wording);
  expect(refused.status).toBe(503);
  expect(inspect([logs, await failed.json(), await refused.json()], { depth: Infinity, showHidden: true }))
    .not.toMatch(/mauve|saffron/);
  expect(await budgetLeft("play")).toBe(14_950_000);
});

test("once the budget is spent, players hear that instead of a problem with their rule", async () => {
  const { gameId } = await openPaidGame();
  await runOut();
  const refused = await submit(gameId, eight);
  expect(await refused.json()).toEqual({ error: "Airtight has spent its budget for scoring new rules. No try used." });
});

test("money held for a running reading isn't spent, so play stays open and the perfect example hidden", async () => {
  const { gameId } = await openPaidGame();
  await leaveInPlay(70_000); // A running reading holds 5¢ of this 7¢, then costs 1.5¢.
  const answer = judge.holdAnswers();
  const first = submit(gameId, eight);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));

  const second = await submit(gameId, nine);
  expect(second.status).toBe(503);
  expect(await second.json()).toEqual({ error: expect.stringContaining("Try again in a minute.") });
  expect((await openGame()).outOfBudget).toBe(false);
  expect((await pick(gameId, { perfect: true })).status).toBe(409);

  answer();
  expect((await first).status).toBe(200);
  expect((await submit(gameId, nine)).status).toBe(200);
  expect((await openGame()).outOfBudget).toBe(true);
});

test("a bill nobody has seen counts as spent once its reading must be over", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const { gameId } = await openPaidGame();
  await leaveInPlay(70_000);
  judge.reply = () => Promise.reject(new Error("timed out"));
  await submit(gameId, eight);
  expect((await openGame()).outOfBudget).toBe(false);
  vi.setSystemTime(new Date("2026-07-05T20:01:16Z"));
  expect((await openGame()).outOfBudget).toBe(true);
});

test("once the longest rule is unaffordable, a shorter one isn't read either", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  judge = await simulateJudge({ padded: false });
  const { gameId } = await openPaidGame();
  judge.reply = () => Promise.reject(new Error("timed out"));
  await submit(gameId, eight);
  const held = 15_000_000 - await budgetLeft("play");
  vi.setSystemTime(new Date("2026-07-05T20:01:16Z"));
  await leaveInPlay(held); // Exactly enough to read a rule of this length again.

  expect((await openGame()).outOfBudget).toBe(true);
  const refused = await submit(gameId, eight);
  expect(await refused.json()).toEqual({ error: expect.stringContaining("spent its budget") });
  expect(judge.sent).toHaveLength(1);
});

test("guests who submit the same new rule together share one paid reading", async () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const { gameId } = await openPaidGame();
  judge.reply = async (rule) => {
    await sleep(20); // Long enough for everyone to arrive while the first reading is still running.
    return { answer: { verdicts: verdictsFor(rule) }, usage };
  };
  // The first round only opens the connections. Later rounds truly collide.
  for (let round = 1; round <= 10; round++) {
    const rule = `Take umbrella ${round} and bring it back.`;
    const network = { address: `192.0.2.${round}` };
    const replies = await Promise.all(Array.from({ length: 3 }, () => submit(gameId, rule, randomUUID(), network)));
    expect(replies.map(({ status }) => status)).toEqual([200, 200, 200]);
    const [first, ...others] = await Promise.all(replies.map((reply) => reply.json()));
    expect(first).toMatchObject({ triesLeft: 2, history: [{ score: 7, rule }] });
    expect(others).toEqual([first, first]);
    expect(judge.sent).toHaveLength(round);
  }
});

test("guests waiting on a failed reading do not each start another paid call", async () => {
  const { gameId } = await openPaidGame();
  const fail = judge.holdAnswers(timeOut);
  const first = submit(gameId, eight);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  const guests = Array.from({ length: 4 }, () => randomUUID());
  const waiting = guests.map((guest) => submit(gameId, eight, guest));
  try {
    await untilWaiting(guests.length);
    // Even the guests sharing someone else's reading need to recover after a reload.
    const pages = await Promise.all(guests.map((guest) => openGame(guest)));
    expect(pages.every((page) => page.reading)).toBe(true);
  } finally {
    fail();
  }
  const replies = await Promise.all([first, ...waiting]);
  expect(replies.map(({ status }) => status)).toEqual([503, 503, 503, 503, 503]);
  expect(judge.sent).toHaveLength(1);
  expect(await budgetLeft("play")).toBe(14_950_000);
  expect(await openGame(guests[0])).toMatchObject({ reading: false, progress: { triesLeft: 3, history: [] } });
});

test.runIf(process.env.TEST_DATABASE_URL)("a failed claim released during the judgment lookup cannot bill a waiter", async ({ onTestFinished }) => {
  const { gameId } = await openPaidGame();
  const fail = judge.holdAnswers(timeOut);
  const first = submit(gameId, eight);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  // A statement trigger also runs when the insert lost the race. Holding judgments itself
  // would block the earlier read of this guest's history, before the claims collide.
  await transaction((db) => db.query(`
    create function pause_claim() returns trigger language plpgsql as $$
      begin perform 1 from reports; return null; end $$;
    create trigger pause_claim after insert on pending_readings for each statement execute function pause_claim();
  `));
  onTestFinished(async () => { await transaction((db) => db.query("drop function pause_claim() cascade")); });
  const gate = await holdQueries("lock table reports in access exclusive mode");
  const waiting = submit(gameId, eight);
  await gate.waitFor(1);
  fail();
  expect((await first).status).toBe(503);
  await gate.release();
  expect((await waiting).status).toBe(503);
  expect(judge.sent).toHaveLength(1);
});

test("a guest with one try left can't pay for two readings at once", async () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const { gameId } = await openPaidGame();
  for (let round = 1; round <= 5; round++) {
    const guest = randomUUID();
    const network = { address: `192.0.2.${round}` };
    await submit(gameId, seven, guest, network);
    await submit(gameId, eight, guest, network);
    const before = judge.sent.length;
    // With this many tabs, one is always next in line when the first reading ends.
    const rivals = Array.from({ length: 8 }, (_, tab) => `Take umbrella ${round} from stand ${tab}.`);
    const replies = await Promise.all(rivals.map((rule) => submit(gameId, rule, guest, network)));
    expect(replies.filter(({ status }) => status === 200)).toHaveLength(1);
    expect(replies.filter(({ status }) => status === 409)).toHaveLength(7);
    expect(judge.sent).toHaveLength(before + 1);
    expect((await openGame(guest)).progress).toMatchObject({ triesLeft: 0, history: [{ score: 7 }, { score: 8 }, { score: 7 }] });
  }
});

test("a failed submission can be retried with a new paid reading, and spends one try", async () => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const action = { submissionId: randomUUID(), rule: eight };
  const { reply } = judge;
  judge.reply = () => Promise.reject(new Error("timed out"));
  expect((await play(gameId, guest, action)).status).toBe(503);
  judge.reply = reply;
  const scored = await (await play(gameId, guest, action)).json();
  expect(scored).toMatchObject({ triesLeft: 2, history: [{ score: 8 }] });
  const recovered = await play(gameId, guest, action);
  expect(recovered.headers.get("X-Submission-Id")).toBe(action.submissionId);
  expect(recovered.headers.has("X-New-Try")).toBe(false);
  expect(await recovered.json()).toEqual(scored);
  expect(judge.sent).toHaveLength(2);
});

test("a submission delivered again during its reading waits for the same score", async () => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const action = { submissionId: randomUUID(), rule: eight };
  const answer = judge.holdAnswers();
  const first = play(gameId, guest, action);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  const again = play(gameId, guest, action);
  answer();
  const scored = await (await first).json();
  expect(scored).toMatchObject({ triesLeft: 2, history: [{ score: 8 }] });
  expect(await (await again).json()).toEqual(scored);
  expect(judge.sent).toHaveLength(1);
});

test("a refresh can wait for this guest's reading without submitting again", async () => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const release = judge.holdAnswers();
  const pending = submit(gameId, eight, guest);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  const waiting = await openGame(guest);
  const stranger = await openGame(randomUUID());
  release();
  await pending;

  expect(waiting).toMatchObject({ reading: true, progress: { triesLeft: 3, history: [] } });
  expect(stranger.reading).toBe(false);
  expect(await openGame(guest)).toMatchObject({ reading: false, progress: { triesLeft: 2, history: [{ score: 8 }] } });
  expect(judge.sent).toHaveLength(1);
});

test.runIf(process.env.TEST_DATABASE_URL)("a reload waits for an accepted submission even before its claim commits", async () => {
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const gate = await holdQueries("lock table pending_readings in share mode");
  const scoring = submit(gameId, eight, guest);
  await gate.waitFor(1);
  const page = await openGame(guest);
  const stranger = await openGame(randomUUID());
  await gate.release();
  expect((await scoring).status).toBe(200);
  expect(page.reading).toBe(true);
  expect(stranger.reading).toBe(false);
  expect(await openGame(guest)).toMatchObject({ reading: false, progress: { triesLeft: 2 } });
});

test("giving up during a reading finishes the game, and the late verdicts add no try", async () => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  await submit(gameId, eight, guest);
  const answer = judge.holdAnswers();
  const late = submit(gameId, nine, guest);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(2));
  const finished = await (await play(gameId, guest, { confirmGiveUp: true })).json();
  expect(finished).toMatchObject({ triesLeft: 0, history: [{ score: 8 }], finish: { bestIndex: 0 } });
  answer();
  expect((await late).status).toBe(409);
  expect((await openGame(guest)).progress).toEqual(finished);
  expect(await budgetLeft("play")).toBe(14_970_000); // Both readings are paid for.
});

test("a submission ID stays with its guest while the rule is being read", async () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const { gameId } = await openPaidGame();
  judge.reply = async (rule) => {
    await sleep(20);
    return { answer: { verdicts: verdictsFor(rule) }, usage };
  };
  for (let round = 1; round <= 10; round++) {
    const submissionId = randomUUID();
    const network = { address: `192.0.2.${round}` };
    const rivals = [1, 2].map((guest) => play(gameId, randomUUID(), { submissionId, rule: `Guest ${guest} takes umbrella ${round}.` }, network));
    expect((await Promise.all(rivals)).map(({ status }) => status).toSorted()).toEqual([200, 409]);
    expect(judge.sent).toHaveLength(round);
  }
});

test("a rule stays claimed for as long as its reading can take, and a very late answer can't replace the next one", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const { gameId } = await openPaidGame();
  const { reply } = judge;
  const answer = judge.holdAnswers();
  const lost = submit(gameId, eight);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));

  // A reading gets a minute and its try is saved soon after. Until then nobody else pays for this rule.
  judge.reply = () => ({ answer: { verdicts: verdictsFor(nine) }, usage });
  vi.setSystemTime(new Date("2026-07-05T20:01:05Z"));
  const next = submit(gameId, eight);
  await sleep(600);
  expect(judge.sent).toHaveLength(1);

  // By now the first reading must have been lost in a crash. The second one disagrees with it.
  vi.setSystemTime(new Date("2026-07-05T20:01:16Z"));
  expect(await (await next).json()).toMatchObject({ history: [{ score: 9 }] });
  answer();
  expect(await (await lost).json()).toMatchObject({ history: [{ score: 9 }] });
  judge.reply = reply;
  expect(await (await submit(gameId, eight)).json()).toMatchObject({ history: [{ score: 9 }] });
  expect(judge.sent).toHaveLength(2);
  expect((await measurements()).days).toMatchObject([{ judgments: 1, unused_readings: 1 }]); // Both were paid for.
});

test("a third try accepted at 11:59:59 Pacific returns only its score once at 12:00:02", async () => {
  vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  await submit(gameId, seven, guest);
  await submit(gameId, nine, guest);
  const action = { submissionId: randomUUID(), rule: eight };
  judge.answerAt("2026-07-02T07:00:02Z");
  const late = await play(gameId, guest, action);
  expect(late.headers.get("cache-control")).toContain("no-store");
  expect(late.headers.get("x-submission-id")).toBe(action.submissionId);
  expect(await late.json()).toEqual({ lateScore: 8 });
  for (const replay of [
    play(gameId, guest, action), play(gameId, randomUUID(), action),
    play(gameId, guest, { share: "scores" }), play(gameId, guest, { revealExample: true }),
  ]) {
    const refused = await replay;
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: expect.any(String) });
  }
  const today = await openGame(guest);
  expect(today.gameId).not.toBe(gameId);
  expect(today.progress).toEqual({ triesLeft: 3, history: [] });
  expect(judge.sent).toHaveLength(3);
});

test("two guests already sharing a reading at midnight each get the old score once", async () => {
  vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
  const { gameId } = await openPaidGame();
  const release = judge.holdAnswers();
  const first = submit(gameId, eight);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  const guest = randomUUID();
  const action = { submissionId: randomUUID(), rule: eight };
  const second = play(gameId, guest, action);
  await untilWaiting();
  vi.setSystemTime(new Date("2026-07-02T07:00:02Z"));
  await sleep(600); // Let the waiting request check at least once after reset.
  release();
  for (const reply of await Promise.all([first, second])) expect(await reply.json()).toEqual({ lateScore: 8 });
  expect((await play(gameId, guest, action)).status).toBe(409);
  expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
  expect(judge.sent).toHaveLength(1);
});

test("two deliveries in flight at reset get one score and unlock no verdicts for reporting", async () => {
  vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const action = { submissionId: randomUUID(), rule: seven };
  const answer = judge.holdAnswers();
  const deliveries = [play(gameId, guest, action), play(gameId, guest, action)];
  await vi.waitFor(() => expect(judge.sent).toHaveLength(1));
  vi.setSystemTime(new Date("2026-07-02T07:00:02Z"));
  answer();
  const replies = await Promise.all(deliveries);
  expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(await replies.find((reply) => reply.ok)!.json()).toEqual({ lateScore: 7 });
  const situation = practice.cases[0].situation;
  expect((await play(gameId, guest, { disagree: 1, situation })).status).toBe(409);
});

test.runIf(process.env.TEST_DATABASE_URL)("a finish waiting to release its claim at midnight unlocks no reports", async () => {
  vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  await submit(gameId, seven, guest);
  const second = await (await submit(gameId, nine, guest)).json();
  const seen = second.history[1].bannedInError.situation;
  const unseen = practice.cases[1].situation; // Only the finish shows how the best rule handled Ben.
  const report = async (situation: string) => (await play(gameId, guest, { disagree: 2, situation })).status;
  expect(await report(unseen)).toBe(409);

  const answer = judge.holdAnswers();
  const third = submit(gameId, eight, guest);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(3));
  const gate = await holdQueries("select 1 from pending_readings for update");
  answer();
  await gate.waitFor(1);
  vi.setSystemTime(new Date("2026-07-02T07:00:02Z"));
  const during = [await report(seen), await report(unseen)];
  await gate.release();

  const late = await third;
  expect(late.headers.get("X-New-Try")).toBe("1");
  expect(await late.json()).toEqual({ lateScore: 8 });
  expect(during).toEqual([200, 409]);
  expect(await report(unseen)).toBe(409);
  vi.setSystemTime(new Date("2026-07-02T08:00:00Z"));
  await openGame(); // Daily cleanup leaves the reviewer only the verdict that was shown.
  const { reports } = await openReview();
  expect((await reports()).waiting).toMatchObject([{ rule: nine, situation: seen }]);
});

test.runIf(process.env.TEST_DATABASE_URL)("a finish still waiting for a shared reading at midnight unlocks no reports", async () => {
  vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  await submit(gameId, seven, guest);
  await submit(gameId, nine, guest);
  const release = judge.holdAnswers();
  const first = submit(gameId, eight);
  await vi.waitFor(() => expect(judge.sent).toHaveLength(3));
  const third = submit(gameId, eight, guest);
  await untilWaiting();
  // Allow the foreign key check on a new try but hold the end of this guest's wait.
  const gate = await holdQueries("select 1 from submissions where waiting_until is not null for no key update");
  release();
  await first;
  await gate.waitFor(1);
  vi.setSystemTime(new Date("2026-07-02T07:00:02Z"));
  const unseen = practice.cases[1].situation;
  const report = await play(gameId, guest, { disagree: 2, situation: unseen });
  await gate.release();
  expect(await (await third).json()).toEqual({ lateScore: 8 });
  expect(report.status).toBe(409);
});

test.runIf(process.env.TEST_DATABASE_URL)("a refresh and a demo reveal delayed across midnight give away no expired result", async () => {
  vi.setSystemTime(new Date("2026-03-09T06:59:59Z"));
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  await submit(gameId, eight, guest);
  await runOut();
  const gate = await holdQueries("lock table ledger in access exclusive mode");
  const page = openGame(guest);
  const demo = pick(gameId, { perfect: true });
  await gate.waitFor(2);
  vi.setSystemTime(new Date("2026-03-09T07:00:00Z"));
  await gate.release();
  const [refreshed, revealed] = await Promise.all([page, demo]);
  expect(refreshed.gameId).not.toBe(gameId);
  expect(refreshed.progress).toEqual({ triesLeft: 3, history: [] });
  expect(revealed.status).toBe(409);
});

test.runIf(process.env.TEST_DATABASE_URL).each([
  ["the ledger", "select 1 from ledger for update"],
  ["the daily limit", "lock table daily_calls in access exclusive mode"],
  ["the reservation", "lock table paid_calls in share mode"],
])("a submission still waiting for %s at reset cannot charge today", async (_, lock) => {
  vi.setSystemTime(new Date("2026-11-02T07:59:59Z"));
  const { gameId } = await openPaidGame();
  const gate = await holdQueries(lock);
  const waiting = submit(gameId, eight);
  await gate.waitFor(1);
  vi.setSystemTime(new Date("2026-11-02T08:00:00Z"));
  await gate.release();
  expect((await waiting).status).toBe(409);
  expect(judge.sent).toHaveLength(0);
  expect(await budgetLeft("play")).toBe(15_000_000);
  expect((await gate.client.query("select 1 from daily_calls")).rowCount).toBe(0);
});

test.runIf(process.env.TEST_DATABASE_URL)("a stalled reservation cannot start a reading after its slot expires", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const { gameId } = await openPaidGame();
  const gate = await holdQueries("lock table paid_calls in share mode");
  const waiting = submit(gameId, eight);
  await gate.waitFor(1);
  vi.setSystemTime(new Date("2026-07-05T20:01:16Z"));
  await gate.release();
  expect((await waiting).status).toBe(429);
  expect(judge.sent).toHaveLength(0);
  expect(await budgetLeft("play")).toBe(15_000_000);
  expect((await gate.client.query("select 1 from daily_calls")).rowCount).toBe(0);
  expect((await submit(gameId, eight)).status).toBe(200);
});

test("an unsafe, stale or finished submission never reaches the provider", async () => {
  const { gameId } = await openPaidGame();
  const finished = randomUUID();
  const action = { submissionId: randomUUID(), rule: practice.winning.rule };
  await play(gameId, finished, action);
  expect(judge.sent).toHaveLength(1);

  for (const unsafe of ["Borrow it.", "<b>Take one.</b>", "Take one.\u0000", "one ".repeat(16), "a".repeat(121)]) {
    expect((await submit(gameId, unsafe)).status).toBe(400);
  }
  expect((await submit(randomUUID(), eight)).status).toBe(409);
  expect((await submit(gameId, eight, finished)).status).toBe(409);
  expect((await play(gameId, randomUUID(), { ...action, rule: eight })).status).toBe(409);
  expect(judge.sent).toHaveLength(1);
  expect(await budgetLeft("play")).toBe(14_985_000);
});

test("continuously retrying the same failed submission hits the network limit without losing a try", async () => {
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const action = { submissionId: randomUUID(), rule: eight };
  judge.reply = timeOut;
  for (let i = 0; i < 6; i++) expect((await play(gameId, guest, action)).status).toBe(503);
  for (let i = 0; i < 4; i++) expect((await play(gameId, guest, action)).status).toBe(429);
  expect(judge.sent).toHaveLength(6);
  expect(await budgetLeft("play")).toBe(14_700_000);
  expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
});

test("a 24-hour pause blocks new readings across networks but saved judgments still score", async () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const before = await (await submit(gameId, eight, guest)).json();
  await leaveInPlay(12_040_000, new Date()); // 4¢ remain in the window. A reading requires 5¢.
  const refused = await submit(gameId, nine, guest, { address: "198.51.100.7" });
  expect(refused.status).toBe(429);
  expect(await refused.json()).toEqual({ error: expect.stringContaining("24-hour") });
  expect((await openGame(guest)).progress).toEqual(before);
  expect((await pick(gameId, { perfect: true })).status).toBe(409);
  expect((await submit(gameId, eight)).status).toBe(200);
  expect(judge.sent).toHaveLength(1);
  expect(await budgetLeft("play")).toBe(12_040_000);
});

test("60 browsers on one network get six new readings per minute and twelve per day", async () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  const before = await (await submit(gameId, eight, guest)).json();

  // Even a burst across different browser cookies must share the remaining five slots.
  const rules = Array.from({ length: 60 }, (_, n) => `Take umbrella ${n} and bring it back.`);
  const replies = await Promise.all(rules.map((rule) => submit(gameId, rule)));
  expect(replies.filter(({ status }) => status === 200)).toHaveLength(5);
  expect(replies.filter(({ status }) => status === 429)).toHaveLength(55);
  expect(judge.sent).toHaveLength(6);
  expect(await budgetLeft("play")).toBe(14_910_000);
  const limited = await submit(gameId, nine, guest);
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("60");
  expect(await limited.json()).toEqual({ error: expect.stringContaining("No try used.") });
  expect((await submit(gameId, eight)).status).toBe(200);

  vi.setSystemTime(new Date("2026-07-05T20:01:00Z"));
  for (let i = 0; i < 6; i++) expect((await submit(gameId, `Take only number ${i}.`)).status).toBe(200);
  vi.setSystemTime(new Date("2026-07-05T20:02:00Z"));

  const refused = await submit(gameId, nine, guest);
  expect(refused.status).toBe(429);
  expect(await refused.json()).toEqual({ error: expect.stringContaining("today's limit") });
  expect((await openGame(guest)).progress).toEqual(before);
  expect(judge.sent).toHaveLength(12);

  // A rule that was already read costs nothing, and another network has a limit of its own.
  expect((await submit(gameId, eight)).status).toBe(200);
  expect((await submit(gameId, nine, randomUUID(), { address: "198.51.100.7" })).status).toBe(200);
  expect(judge.sent).toHaveLength(13);

  vi.setSystemTime(new Date("2026-07-06T07:00:01Z"));
  const tomorrow = await openPaidGame();
  expect((await submit(tomorrow.gameId, eight)).status).toBe(200);
});
