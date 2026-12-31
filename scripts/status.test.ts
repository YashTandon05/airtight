import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, onTestFinished, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import { clearExpiredGames } from "../src/server/cleanup.ts";
import { transaction } from "../src/server/postgres.ts";
import { savePuzzles } from "../src/server/rotation.ts";
import { play, submit } from "../tests/play.ts";
import { standIns } from "../tests/puzzles.ts";
import { openPaidGame, simulateJudge, timeOut } from "../tests/simulated-judge.ts";

const status = () => spawnSync(process.execPath, ["scripts/status.ts"], { encoding: "utf8" });

test("in a worktree, which has no live settings, the status says it read the local database", () => {
  const { stdout } = spawnSync(process.execPath, ["scripts/status.ts"], { encoding: "utf8", env: { ...process.env, DATABASE_URL: "" } });
  expect(stdout.split("\n")[0]).toBe("Database           the local one that `npm run dev` uses");
});

test.runIf(process.env.TEST_DATABASE_URL)("the status sums up what's saved, spent and waiting, and changes nothing", async () => {
  const judge = await simulateJudge();
  await transaction((db) => db.query("truncate puzzles cascade"));
  const nothing = { status: 0, stderr: "", stdout: `\
Database           the server in DATABASE_URL
Next puzzle        none saved
Open day           none
Last cleaned up    none yet
Testing money      $0.000000 for 0 calls, $5.000000 left
Play money         $0.000000 for 0 calls, $15.000000 left
Reports to review  0
` };
  expect(status()).toMatchObject(nothing);
  expect(status()).toMatchObject(nothing); // Looking doesn't open a day.

  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-07T20:00:00Z") });
  onTestFinished(() => void vi.useRealTimers());
  await submit((await openPaidGame()).gameId, "Carry a cobalt umbrella.");
  vi.setSystemTime(new Date("2026-03-09T20:00:00Z"));
  await transaction(clearExpiredGames);
  const { gameId } = await openPaidGame();
  const alex = randomUUID();
  await submit(gameId, "Carry a tangerine umbrella.", alex);
  await play(gameId, alex, { disagree: 1, situation: practice.cases[0].situation });
  judge.reply = timeOut; // The provider may still bill this one, so all it reserved stays spoken for.
  await submit(gameId, "Carry a turquoise umbrella.");
  const [baskets] = standIns;
  await transaction((db) => savePuzzles(db, [puzzleSchema.parse(practice), baskets]));
  expect(status()).toMatchObject({ status: 0, stderr: "", stdout: `\
Database           the server in DATABASE_URL
Next puzzle        ${baskets.id}, fresh
After that         ${practice.id}, last played 2026-03-09
Open day           2026-03-09 with ${practice.id}, judged by simulated-v1: 1 try in a rehearsal
Last cleaned up    2026-03-07
Testing money      $0.000000 for 0 calls, $5.000000 left
Play money         $0.030000 for 3 calls (1 unconfirmed), $14.920000 left
Reports to review  1
` });

  await transaction((db) => db.query("update daily_games set rehearsal = false"));
  expect(status().stdout).toContain("judged by simulated-v1: 1 try by real players\n");
});
