import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { checkPuzzle, puzzleSchema, type Puzzle } from "../game/puzzle.ts";

export const PRIVATE_FOLDER = join(mainCheckout(), "private");
export const PRIVATE_PUZZLES = join(PRIVATE_FOLDER, "puzzles");
export const PRIVATE_PUZZLE = join(PRIVATE_PUZZLES, "office-fridge.json");
export const PRACTICE_PUZZLE = "puzzles/practice-umbrellas.json";

/** A clone without the private puzzle gets the practice one. */
export function puzzleFile() {
  return fromRoot(process.env.AIRTIGHT_PUZZLE_FILE ?? (existsSync(PRIVATE_PUZZLE) ? PRIVATE_PUZZLE : PRACTICE_PUZZLE));
}

/** Reads a JSON file. Node's own error can quote a broken one, so this names only the file. */
export function readJson(file: string): unknown {
  const text = readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${file} isn't valid JSON.`);
  }
}

/** Reads a playable puzzle from disk at request time, so its cases never enter a bundle. */
export function loadPuzzle(file = puzzleFile()): Puzzle {
  if (!existsSync(file)) throw new Error(`${file} is missing.`);
  const { data: puzzle, error } = puzzleSchema.safeParse(readJson(file));
  if (error) throw new Error(`${file} isn't a valid puzzle: ${z.prettifyError(error)}`);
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
