import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { holdQueries } from "../../tests/hold-queries.ts";
import { measure, play, submit } from "../../tests/play.ts";
import { openPaidGame, simulateJudge, usage } from "../../tests/simulated-judge.ts";
import { verdictsFor } from "../../tests/openai-response.ts";
import { clearExpiredGames } from "./cleanup.ts";
import { openGame } from "./game.ts";
import { transaction } from "./postgres.ts";
import { budgetLeft, settle } from "./spending.ts";

let judge: Awaited<ReturnType<typeof simulateJudge>>;
beforeEach(async () => void (judge = await simulateJudge()));
afterEach(() => void vi.useRealTimers());

/** Every row that's still saved, by table. A table added later is checked too. */
function everythingSaved() {
  return transaction(async (db) => {
    const { rows: tables } = await db.query<{ name: string }>(
      "select table_name as name from information_schema.tables where table_schema = current_schema() order by name",
    );
    const saved: Record<string, unknown[]> = {};
    for (const { name } of tables) {
      const { rows } = await db.query<{ saved: unknown }>(`select to_jsonb(${name}) as saved from ${name}`);
      if (rows.length) saved[name] = rows.map((row) => row.saved);
    }
    return saved;
  });
}

test("cleanup keeps counts, times and bills, but no wording, link or player beyond a verdict someone reported", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-07T20:00:00Z") });
  await openPaidGame();
  vi.setSystemTime(new Date("2026-03-09T06:59:50Z"));
  const { gameId } = await openPaidGame();
  const [alex, bea] = [randomUUID(), randomUUID()];
  const [first, second, friends] = [randomUUID(), randomUUID(), randomUUID()];
  const shared = "Carry a cobalt umbrella.";
  const reported = "Carry a tangerine umbrella.";
  judge.reply = (rule) => {
    vi.setSystemTime(Date.now() + 1250);
    const verdicts = verdictsFor(rule).map((entry, index) => ({
      ...entry, reason: index === 0 ? `Quoting “${rule}”` : "The magpie explanation.",
    }));
    return { answer: { verdicts }, usage };
  };
  // Alex played yesterday too. Today they score, revise, give up, share and report.
  await play(gameId, alex, { submissionId: first, rule: reported }, { lastPlayed: "2026-03-07" });
  await measure(alex, { submissionId: first, feedbackMs: 1400 });
  await play(gameId, alex, { submissionId: second, rule: shared });
  await measure(alex, { submissionId: second, feedbackMs: 1300 });
  await play(gameId, alex, { confirmGiveUp: true });
  const { resultId } = await (await play(gameId, alex, { share: 2 })).json();
  expect((await measure(alex, { gameId, copied: 2 })).status).toBe(204);
  expect((await play(gameId, alex, { disagree: 1, situation: practice.cases[0].situation })).status).toBe(200);
  // Bea arrives through the link and reuses the judgment.
  expect((await play(gameId, bea, { viewResult: resultId })).status).toBe(200);
  await play(gameId, bea, { submissionId: friends, rule: shared });
  await measure(bea, { submissionId: friends, feedbackMs: 80 });
  judge.reply = () => Promise.reject(new Error("No bill yet"));
  expect((await submit(gameId, "Carry a turquoise umbrella.")).status).toBe(503);
  const { rows: [bill] } = await transaction((db) => db.query("select id from paid_calls where charged is null"));
  await transaction(async (db) => {
    // A server that crashed before releasing its claim left this row.
    await db.query("insert into pending_readings (game_id, guest_id, wording_hash, expires_at) values ($1, $2, 42, $3)", [gameId, alex, new Date()]);
    // The budget lasts all day here, but on another day it won't.
    await db.query("insert into turned_away (game_id, guest_id) values ($1, $2)", [gameId, bea]);
  });
  const ids = [gameId, alex, bea, first, second, friends, resultId];
  const during = JSON.stringify(await everythingSaved());
  for (const text of [...ids, "cobalt", "tangerine", "magpie"]) expect(during).toContain(text); // So the check below can find them.
  vi.setSystemTime(new Date("2026-03-09T08:00:00Z"));
  await transaction(clearExpiredGames);
  await transaction(clearExpiredGames);

  // Check the storage itself. A stale link returning 404 would prove nothing about deletion.
  const { reports, puzzles, ...kept } = await everythingSaved();
  expect(Object.keys(kept)).toEqual(["daily_totals", "ledger", "paid_calls"]);
  expect(JSON.stringify(kept)).not.toMatch(/cobalt|tangerine|turquoise|magpie/);
  expect(puzzles).toMatchObject([{ id: practice.id }]);
  expect(reports).toMatchObject([{ rule: reported, reason: `Quoting “${reported}”` }]);
  for (const id of ids) expect(JSON.stringify([reports, kept])).not.toContain(id);
  expect(kept.daily_totals).toEqual([expect.objectContaining({ day: "2026-03-07", players: 0 }), {
    day: "2026-03-08", rehearsal: true, judge_version: "simulated-v1", puzzle_id: practice.id,
    players: 2, returning_players: 1, players_with_a_miss: 2, players_who_revised: 1, finishes: 1, perfect_scores: 0,
    submissions: 4, failed_submissions: 1, budget_refusals: 0, network_refusals: 0, turned_away: 1,
    tries: 3, revisions: 1, fresh_tries: 2, waited_tries: 0, retried_tries: 0,
    fresh_feedback_ms: [1300, 1400], waited_feedback_ms: [], reused_feedback_ms: [80], retried_feedback_ms: [],
    links: 1, copied_links: 1, arrivals: 1, resulting_games: 1,
    judgments: 2, unused_readings: 1, timed_judgments: 2, reading_ms: 2500,
  }]);
  // Apart from the judge's version and the puzzle's ID, a saved day has nowhere to put a word.
  const { rows: columns } = await transaction((db) => db.query(
    `select column_name from information_schema.columns
      where table_schema = current_schema() and table_name = 'daily_totals' and udt_name not in ('date', 'bool', 'int4', 'int8', '_int4')
      order by column_name`,
  ));
  expect(columns).toEqual([{ column_name: "judge_version" }, { column_name: "puzzle_id" }]);

  expect(await budgetLeft("play")).toBe(14_920_000);
  expect(await settle(bill.id, usage)).toBe(true);
  expect(await budgetLeft("play")).toBe(14_955_000);
});

test.runIf(process.env.TEST_DATABASE_URL)("a visit during cleanup skips the day already being counted", async () => {
  vi.setSystemTime(new Date("2026-11-02T07:59:59Z"));
  const { gameId } = await openGame();
  await submit(gameId, practice.winning.rule);
  vi.setSystemTime(new Date("2026-11-02T09:00:00Z"));
  const gate = await holdQueries("lock table scored_tries in share mode"); // Reads carry on, but deletes wait.
  const cleanup = transaction(clearExpiredGames);
  await gate.waitFor(1); // It has saved the day's counts and hasn't committed them.
  const visit = openGame();
  const first = await Promise.race([visit.then(() => "the page"), sleep(2000, "the cleanup")]);
  await gate.release();
  await Promise.all([cleanup, visit]); // Counting the day again would fail, and the visitor would get an error.
  expect(first).toBe("the page");
  const totals = await gate.client.query("select tries, finishes from daily_totals where day = '2026-11-01'");
  expect(totals.rows).toEqual([{ tries: 1, finishes: 1 }]);
});
