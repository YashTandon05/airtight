import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkPuzzle, puzzleSchema, type Puzzle } from "../game/puzzle.ts";

export const PRIVATE_PUZZLE = "private/puzzles/office-fridge.json";
export const PRACTICE_PUZZLE = "puzzles/practice-umbrellas.json";

/**
 * Reads the playable puzzle from disk at request time, so its cases never
 * enter a bundle. A clone without the private puzzle gets the practice one.
 */
export function loadPuzzle(): Puzzle {
  const file = process.env.AIRTIGHT_PUZZLE_FILE ?? (existsSync(fromRoot(PRIVATE_PUZZLE)) ? PRIVATE_PUZZLE : PRACTICE_PUZZLE);
  const puzzle = puzzleSchema.parse(JSON.parse(readFileSync(fromRoot(file), "utf8")));
  const problems = checkPuzzle(puzzle);
  if (problems.length > 0) throw new Error(`${file} is not playable: ${problems.join("; ")}`);
  return puzzle;
}

function fromRoot(file: string) {
  return join(/* turbopackIgnore: true */ process.cwd(), file);
}
