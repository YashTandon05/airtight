import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterEach, expect, test, vi } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { play, submit } from "../../tests/play.ts";
import { openPaidGame, simulateJudge, usage, verdictsFor } from "../../tests/simulated-judge.ts";
import { clearExpiredGames } from "./cleanup.ts";
import { openGame } from "./game.ts";
import { transaction } from "./postgres.ts";
import { budgetLeft, settle } from "./spending.ts";

afterEach(() => void vi.useRealTimers());

test("cleanup keeps totals and unsettled bills, and only the verdict explicitly reported", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-09T06:59:50Z") });
  const judge = await simulateJudge();
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const shared = "Carry a cobalt umbrella.";
  const reported = "Carry a tangerine umbrella.";
  judge.reply = (rule) => {
    vi.setSystemTime(Date.now() + 1250);
    const verdicts = verdictsFor(rule).map((entry, index) => ({
      ...entry, reason: index === 0 ? `Quoting “${rule}”` : "The magpie explanation.",
    }));
    return { answer: { verdicts }, usage };
  };
  await submit(gameId, reported, guest);
  await submit(gameId, shared, guest);
  await play(gameId, guest, { confirmGiveUp: true });
  expect((await play(gameId, guest, { share: 2 })).status).toBe(200);
  expect((await play(gameId, guest, { disagree: 1, situation: practice.cases[0].situation })).status).toBe(200);
  await submit(gameId, shared); // A second player reuses the judgment.
  judge.reply = () => Promise.reject(new Error("No bill yet"));
  expect((await submit(gameId, "Carry a turquoise umbrella.")).status).toBe(503);
  const { rows: [bill] } = await transaction((db) => db.query("select id from paid_calls where charged is null"));
  // A server that crashed before releasing its claim left this row.
  await transaction((db) => db.query(
    "insert into pending_readings (game_id, guest_id, wording_hash, expires_at) values ($1, $2, 42, $3)",
    [gameId, guest, new Date()],
  ));
  vi.setSystemTime(new Date("2026-03-09T08:00:00Z"));
  await transaction(clearExpiredGames);
  await transaction(clearExpiredGames);

  // Check the storage itself. A stale link returning 404 would prove nothing about deletion.
  await transaction(async (db) => {
    for (const table of ["scored_tries", "judgments", "submissions", "surrenders", "shared_results",
      "pending_readings", "daily_calls", "daily_games"]) {
      expect((await db.query(`select 1 from ${table}`)).rows, table).toEqual([]);
    }
    expect((await db.query("select id from puzzles")).rows).toEqual([{ id: practice.id }]);
    const reports = await db.query("select rule, reason from reports");
    expect(reports.rows).toEqual([{ rule: reported, reason: `Quoting “${reported}”` }]);
    const totals = await db.query("select to_jsonb(daily_totals) as saved from daily_totals");
    expect(totals.rows).toEqual([{ saved: {
      day: "2026-03-08", players: 2, submissions: 4, tries: 3, finishes: 1, links: 1,
      judgments: 2, timed_judgments: 2, reading_ms: 2500,
    } }]);
    const calls = await db.query("select to_jsonb(paid_calls) as saved from paid_calls");
    expect(JSON.stringify(calls.rows)).not.toMatch(/cobalt|tangerine|turquoise|magpie/);
  });
  expect(await budgetLeft("play")).toBe(14_920_000);
  expect(await settle(bill.id, usage)).toBe(true);
  expect(await budgetLeft("play")).toBe(14_955_000);
});

test.runIf(process.env.TEST_DATABASE_URL)("a visit during cleanup skips the day already being counted", async () => {
  vi.setSystemTime(new Date("2026-11-02T07:59:59Z"));
  const { gameId } = await openGame();
  await submit(gameId, practice.winning.rule);
  vi.setSystemTime(new Date("2026-11-02T09:00:00Z"));
  const gate = new Client({ connectionString: process.env.DATABASE_URL });
  await gate.connect();
  try {
    await gate.query("begin; lock table daily_totals in access exclusive mode");
    const cleanup = transaction(clearExpiredGames);
    await vi.waitFor(async () => {
      const waiting = await gate.query("select 1 from pg_locks where relation = 'daily_totals'::regclass and not granted");
      expect(waiting.rowCount).toBe(1);
    });
    let opened = false;
    const visit = openGame().then((game) => {
      opened = true;
      return game;
    });
    await vi.waitFor(async () => {
      const waiting = await gate.query("select 1 from pg_locks where relation = 'daily_totals'::regclass and not granted");
      expect(opened || waiting.rowCount === 2).toBe(true);
    });
    await gate.query("commit");
    await Promise.all([cleanup, visit]);
    const totals = await gate.query("select tries, finishes from daily_totals where day = '2026-11-01'");
    expect(totals.rows).toEqual([{ tries: 1, finishes: 1 }]);
  } finally {
    await gate.end();
  }
});
