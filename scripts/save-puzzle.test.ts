import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../src/server/game.ts";
import { sealCases } from "./find-leaks.ts";

const sealed = { ...practice, id: `sealed ${practice.id}`, title: "A sealed puzzle", salt: "Any old salt" };
const seals = { "office-fridge": sealCases(sealed) };

/** Runs the command in a checkout with these puzzle files. Without a real database, it can only get as far as refusing. */
function savePuzzle(files: Record<string, object | string>, DATABASE_URL = "postgres://nobody@127.0.0.1:1/nowhere") {
  const cwd = mkdtempSync(join(tmpdir(), "airtight-"));
  onTestFinished(() => rmSync(cwd, { recursive: true }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), typeof content === "string" ? content : JSON.stringify(content));
  }
  return spawnSync(process.execPath, [resolve("scripts/save-puzzle.ts")], {
    cwd, encoding: "utf8", env: { ...process.env, DATABASE_URL, AIRTIGHT_PUZZLE_FILE: undefined },
  });
}

test.runIf(process.env.TEST_DATABASE_URL).each([
  ["private puzzle with its seal", "2026-07-05", sealed, { "private/puzzles/office-fridge.json": sealed, "puzzles/seals.json": seals }],
  ["practice puzzle in a clone", "2026-07-06", practice, { "puzzles/practice-umbrellas.json": practice, "puzzles/seals.json": seals }],
])("the next day opens with the %s, and the command prints only its ID", async (_, day, puzzle, files) => {
  const saved = savePuzzle(files, process.env.DATABASE_URL);
  expect(saved).toMatchObject({ status: 0, stderr: "", stdout: `New days will open with ${puzzle.id}.\n` });
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", undefined);
  vi.setSystemTime(new Date(`${day}T20:00:00Z`));
  onTestFinished(() => void vi.unstubAllEnvs().useRealTimers());
  expect((await openGame()).title === puzzle.title).toBe(true);
});

const [first, ...others] = sealed.cases;
const changed = { ...sealed, cases: [{ ...first, situation: "Ana returns two." }, ...others] };
const unmatched = /^The cases in office-fridge\.json don't match a seal in puzzles\/seals\.json\.\n$/;
test.each([
  ["whose case changed after it was sealed", changed, seals, unmatched],
  ["without a seal", sealed, {}, unmatched],
  ["that isn't valid JSON", '{ "rule": Purple giraffes must whistle }', seals, /office-fridge\.json isn't valid JSON\.\n$/],
])("a private puzzle %s isn't saved, and the command quotes nothing from it", (_, puzzle, sealsFile, problem) => {
  const refused = savePuzzle({ "private/puzzles/office-fridge.json": puzzle, "puzzles/seals.json": sealsFile });
  expect(refused).toMatchObject({ status: 1, stdout: "", stderr: expect.stringMatching(problem) });
  expect(refused.stderr).not.toContain("Purple");
});

test("without a database to save it in, the command says so and fails", () => {
  const refused = savePuzzle({ "private/puzzles/office-fridge.json": sealed, "puzzles/seals.json": seals }, "");
  expect(refused).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("DATABASE_URL") });
});
