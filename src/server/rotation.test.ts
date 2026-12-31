import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Puzzle } from "../game/puzzle.ts";
import { holdQueries } from "../../tests/hold-queries.ts";
import { letter, standIns } from "../../tests/puzzles.ts";
import { openGame } from "./game.ts";
import { PRACTICE_PUZZLE } from "./load-puzzle.ts";
import { transaction } from "./postgres.ts";
import { savePuzzles } from "./rotation.ts";

const [a, b, c, d] = standIns;
const save = (...puzzles: Puzzle[]) => transaction((db) => savePuzzles(db, puzzles));

beforeEach(async () => {
  await transaction((db) => db.query("truncate puzzles, daily_totals cascade"));
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", undefined); // As on a host.
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** Which stand-in someone gets at noon on each of these days, by letter. A failure could print the title of a private puzzle otherwise. */
async function openOn(...days: string[]) {
  const opened = [];
  for (const day of days) {
    vi.setSystemTime(new Date(`${day}T19:00:00Z`));
    const { title } = await openGame();
    opened.push(letter(standIns.findIndex((puzzle) => puzzle.title === title)));
  }
  return opened.join("");
}

test("a new day opens with a fresh puzzle, and without one, the puzzle that has rested longest comes back", async () => {
  await save(a, b, c);
  expect(await openOn("2026-07-04", "2026-07-05", "2026-07-06", "2026-07-07")).toBe("abca");
  await save(a, b, c, d);
  expect(await openOn("2026-07-07")).toBe("a"); // The day was already open.
  // Nobody visits for a week. That skips no puzzle.
  expect(await openOn("2026-07-15", "2026-07-16", "2026-07-17", "2026-07-18", "2026-07-19")).toBe("dbcad");
});

test("a puzzle left out of the next save doesn't come back, but the day it opened keeps it", async () => {
  await save(a, b);
  expect(await openOn("2026-07-04", "2026-07-05")).toBe("ab");
  await save(a, c); // Someone found a mistake in b, and c replaces it.
  expect(await openOn("2026-07-05", "2026-07-06", "2026-07-07", "2026-07-08")).toBe("bcac");
});

test("fresh puzzles open in the order they were saved, even after the whole rotation is saved again", async () => {
  vi.setSystemTime(new Date("2026-07-03T19:00:00Z"));
  await save(b);
  vi.setSystemTime(new Date("2026-07-03T20:00:00Z"));
  await save(a, b);
  expect(await openOn("2026-07-04", "2026-07-05")).toBe("ba");
});

test("a saved puzzle can't change without a new ID, and a refused save leaves the rotation alone", async () => {
  await save(a, b);
  await expect(save(c, { ...b, goal: "Keep every helmet dry." })).rejects.toThrow("needs a new ID");
  expect(await openOn("2026-07-04", "2026-07-05", "2026-07-06")).toBe("aba");
  expect((await openGame()).goal === a.goal).toBe(true);
});

test("AIRTIGHT_PUZZLE_FILE still picks a puzzle to practice, whatever is saved", async () => {
  await save(a, b);
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", PRACTICE_PUZZLE);
  expect(await openOn("2026-07-04")).toBe("e"); // The last stand-in has the practice puzzle's title.
});

test.runIf(process.env.TEST_DATABASE_URL)("everyone gets one puzzle, even if a day opens while another visitor is choosing its puzzle", async () => {
  await save(a, b);
  vi.setSystemTime(new Date("2026-07-04T19:00:00Z"));
  const gate = await holdQueries("lock table daily_totals in access exclusive mode");
  const visit = openOn("2026-07-04");
  await gate.waitFor(1); // This visitor saw no game yet, and will see that a has had its day.
  await gate.client.query("insert into daily_games (day, puzzle_id, judge_version) values ('2026-07-04', $1, 'fixed-v1')", [a.id]);
  await gate.release();
  expect(await visit).toBe("a");
  expect(await openOn("2026-07-05")).toBe("b");
});
