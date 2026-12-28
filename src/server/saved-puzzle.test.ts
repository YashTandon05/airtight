import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practiceFile from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema, type Puzzle } from "../game/puzzle.ts";
import { openGame } from "./game.ts";
import { PRACTICE_PUZZLE, savePuzzle } from "./load-puzzle.ts";
import { transaction } from "./postgres.ts";

const practice = puzzleSchema.parse(practiceFile);
const [first, second] = ["first", "second"].map((title) => ({ ...practice, id: `${title} ${practice.id}`, title }));
const save = (puzzle: Puzzle) => transaction((db) => savePuzzle(db, puzzle));

beforeEach(async () => {
  await transaction((db) => db.query("truncate puzzles cascade"));
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", undefined); // As on a host.
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const noon = (date: string) => vi.setSystemTime(new Date(`${date}T19:00:00Z`));

/** Whether today's visitors get this puzzle. Anything else could be the private one, so a failure mustn't print it. */
const opens = async ({ title }: Puzzle) => (await openGame()).title === title;

test("each new day opens with the puzzle saved last, and a day that's already open keeps its own", async () => {
  noon("2026-07-04");
  await save(first);
  noon("2026-07-05");
  expect(await opens(first)).toBe(true);
  await save(second);
  expect(await opens(first)).toBe(true);
  noon("2026-07-06");
  expect(await opens(second)).toBe(true);
  await save(first); // It returns.
  noon("2026-07-07");
  expect(await opens(first)).toBe(true);
  noon("2026-07-08");
  expect(await opens(first)).toBe(true);
});

test("a saved puzzle can't change without a new ID", async () => {
  await save(first);
  await expect(save({ ...first, goal: "Keep every umbrella dry." })).rejects.toThrow("needs a new ID");
  expect((await openGame()).goal === first.goal).toBe(true);
});

test("AIRTIGHT_PUZZLE_FILE still picks a puzzle to practice, whatever is saved", async () => {
  await save(first);
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", PRACTICE_PUZZLE);
  expect(await opens(practice)).toBe(true);
});
