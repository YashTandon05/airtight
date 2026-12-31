import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { transaction } from "../src/server/postgres.ts";
import { savePuzzles } from "../src/server/rotation.ts";
import { play, submit } from "../tests/play.ts";
import { standIns } from "../tests/puzzles.ts";
import { verdictsFor } from "../tests/openai-response.ts";
import { openPaidGame, simulateJudge, usage } from "../tests/simulated-judge.ts";

const key = "sk-made-up-tangerine";
const check = (files: string[], OPENAI_API_KEY = key) =>
  spawnSync(process.execPath, ["scripts/check-logs.ts", ...files], { encoding: "utf8", env: { ...process.env, OPENAI_API_KEY } });

/** Saves a log with one JSON line for each message, as Vercel's CLI prints them. */
function log(...messages: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "airtight-logs-"));
  onTestFinished(() => rmSync(folder, { recursive: true }));
  const file = join(folder, "logs.jsonl");
  writeFileSync(file, messages.map((message) => `${JSON.stringify({ message })}\n`).join(""));
  return file;
}

test.runIf(process.env.TEST_DATABASE_URL)("logs with a player's words, a guest, a link or a key fail, and only labels are printed", async () => {
  const judge = await simulateJudge();
  judge.reply = (rule) => ({ answer: { verdicts: verdictsFor(rule).map((entry) => ({ ...entry, reason: "The magpie explanation." })) }, usage });
  const quiet = log("GET / 200", "POST /api/tries 200");
  expect(check([quiet])).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("no game") });

  const { gameId } = await openPaidGame();
  const alex = randomUUID();
  const rule = 'Carry a "cobalt" umbrella.'; // A log escapes the quotes.
  expect((await submit(gameId, "Carry a turquoise umbrella.")).status).toBe(200);
  expect((await submit(gameId, rule, alex)).status).toBe(200);
  await play(gameId, alex, { confirmGiveUp: true });
  const { resultId } = await (await play(gameId, alex, { share: "scores" })).json();
  const nothing = `${quiet}: 2 lines, nothing private\n`;
  expect(check([quiet])).toMatchObject({ status: 0, stderr: "", stdout: nothing });
  expect(check([quiet], "").status).toBe(0); // A key that isn't set can't leak.

  await transaction((db) => savePuzzles(db, [standIns[0]]));
  expect(check([log(standIns[0].winning.rule)]).stderr).toContain("1 line, found winning rule"); // It hasn't had a day yet.

  const leaky = log(practice.winning.rule, `Scored "${rule}"`, "The magpie explanation.", `Hello ${alex}`, `GET /results/${resultId} 200`, `Bearer ${key}`);
  expect(check([quiet, leaky])).toMatchObject({ status: 1, stdout: "", stderr: `\
${nothing}${leaky}: 6 lines, found winning rule, player's rule, judge's reason, guest, shared link, OpenAI key
` });
});

test("without a file to check, the command says how to name one", () => {
  expect(check([])).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("npm run check:logs -- ") });
});
