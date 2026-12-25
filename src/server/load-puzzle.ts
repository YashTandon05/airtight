import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkPuzzle, puzzleSchema, type Puzzle } from "../game/puzzle.ts";

export const PRIVATE_FOLDER = join(mainCheckout(), "private");
export const PRIVATE_PUZZLE = join(PRIVATE_FOLDER, "puzzles/office-fridge.json");
export const PRACTICE_PUZZLE = "puzzles/practice-umbrellas.json";

/**
 * Reads the playable puzzle from disk at request time, so its cases never
 * enter a bundle. A clone without the private puzzle gets the practice one.
 */
export function loadPuzzle(): Puzzle {
  const file = process.env.AIRTIGHT_PUZZLE_FILE ?? (existsSync(PRIVATE_PUZZLE) ? PRIVATE_PUZZLE : PRACTICE_PUZZLE);
  const puzzle = puzzleSchema.parse(JSON.parse(readFileSync(fromRoot(file), "utf8")));
  const problems = checkPuzzle(puzzle);
  if (problems.length > 0) throw new Error(`${file} is not playable: ${problems.join("; ")}`);
  return puzzle;
}

function fromRoot(file: string) {
  return resolve(/* turbopackIgnore: true */ process.cwd(), file);
}

/** Git ignores the private folder, so only the main checkout has one. A worktree's .git is a file pointing there. */
function mainCheckout() {
  const git = fromRoot(".git");
  if (!statSync(git, { throwIfNoEntry: false })?.isFile()) return fromRoot(".");
  return readFileSync(git, "utf8").match(/^gitdir: (.+)[\\/]\.git[\\/]worktrees[\\/]/)?.[1] ?? fromRoot(".");
}
