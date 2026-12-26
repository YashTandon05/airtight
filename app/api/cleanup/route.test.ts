import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { origin, play, submit } from "../../../tests/play.ts";
import { GET } from "./route.ts";

test("only the scheduled request can clear a quiet day, without needing another visitor", async ({ onTestFinished }) => {
  onTestFinished(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
  vi.setSystemTime(new Date("2026-11-02T07:59:59Z"));
  const { gameId } = await openGame();
  const guest = randomUUID();
  await submit(gameId, practice.examples[1].rule, guest);
  const run = (secret: string) => GET(new Request(`${origin}/api/cleanup`, {
    headers: { authorization: `Bearer ${secret}` },
  }));
  const secret = randomUUID();
  vi.stubEnv("CRON_SECRET", secret);
  vi.setSystemTime(new Date("2026-11-02T08:59:59Z"));
  expect((await run(secret)).status).toBe(204);
  vi.setSystemTime(new Date("2026-11-02T09:00:00Z"));
  vi.stubEnv("CRON_SECRET", undefined);
  expect((await run("undefined")).status).toBe(401);
  vi.stubEnv("CRON_SECRET", secret);
  expect((await run("wrong")).status).toBe(401);
  const report = () => play(gameId, guest, { disagree: 1, situation: practice.cases[0].situation });
  expect((await report()).status).toBe(200);
  expect((await run(secret)).status).toBe(204);
  expect((await report()).status).toBe(409);
  expect((await transaction((db) => db.query("select 1 from daily_games"))).rows).toEqual([]);
});
