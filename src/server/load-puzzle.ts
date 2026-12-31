import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkPuzzle, puzzleSchema, type Puzzle } from "../game/puzzle.ts";
import type { Connection } from "./postgres.ts";

export const PRIVATE_FOLDER = join(mainCheckout(), "private");
export const PRIVATE_PUZZLE = join(PRIVATE_FOLDER, "puzzles/office-fridge.json");
export const PRACTICE_PUZZLE = "puzzles/practice-umbrellas.json";

/** The puzzle a new day opens with. AIRTIGHT_PUZZLE_FILE can name one, and otherwise it's the one saved last. */
export async function nextPuzzle(db: Connection): Promise<Puzzle> {
  if (!process.env.AIRTIGHT_PUZZLE_FILE) {
    const { rows: [saved] } = await db.query<{ pack: Puzzle }>(
      "select pack from puzzles where saved_at is not null order by saved_at desc limit 1",
    );
    if (saved) return saved.pack;
  }
  return loadPuzzle();
}

/** Saves a puzzle for new days to open with. Its ID stands for this content in old games and reports, so neither can change alone. */
export async function savePuzzle(db: Connection, puzzle: Puzzle) {
  const { rows } = await db.query(
    `insert into puzzles (id, pack, saved_at) values ($1, $2, now())
     on conflict (id) do update set saved_at = excluded.saved_at where puzzles.pack = excluded.pack returning 1`,
    [puzzle.id, puzzle],
  );
  if (!rows.length) throw new Error(`The database already has a different ${puzzle.id}. A changed puzzle needs a new ID.`);
}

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

/** Reads the playable puzzle from disk at request time, so its cases never enter a bundle. */
export function loadPuzzle(): Puzzle {
  const file = puzzleFile();
  if (!existsSync(file)) {
    throw new Error(`${file} is missing. A host opens days with a puzzle from its database, so save one there with \`npm run save:puzzle\`.`);
  }
  const puzzle = puzzleSchema.parse(readJson(file));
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
