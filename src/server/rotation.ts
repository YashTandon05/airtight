import { existsSync } from "node:fs";
import type { Puzzle } from "../game/puzzle.ts";
import { loadPuzzle, puzzleFile } from "./load-puzzle.ts";
import type { Connection } from "./postgres.ts";

/**
 * The saved puzzles in the order new days will open with them, and the last day each one had. A puzzle that hasn't had a day
 * yet goes first. After those, the one that has rested longest comes back.
 */
export async function rotation(db: Connection) {
  const { rows } = await db.query<{ pack: Puzzle; lastDay: string | null }>(
    `select pack, (
       select max(day)::text from (select day, puzzle_id from daily_games union all select day, puzzle_id from daily_totals) days
        where puzzle_id = puzzles.id
     ) as "lastDay"
       from puzzles where saved_at is not null order by "lastDay" nulls first, saved_at, id`,
  );
  return rows;
}

/** The puzzle a new day opens with. AIRTIGHT_PUZZLE_FILE can name one, and a database with none saved gets one from a file. */
export async function nextPuzzle(db: Connection): Promise<Puzzle> {
  if (!process.env.AIRTIGHT_PUZZLE_FILE) {
    const [next] = await rotation(db);
    if (next) return next.pack;
    if (!existsSync(puzzleFile())) throw new Error("No puzzle is in rotation. A host has no puzzle files, so save some with `npm run save:puzzles`.");
  }
  return loadPuzzle();
}

/**
 * Puts these puzzles in rotation and takes out any others, such as one that a corrected puzzle replaces. An ID stands for its
 * content in old games and reports, so neither can change alone.
 */
export async function savePuzzles(db: Connection, puzzles: Puzzle[]) {
  await db.query("update puzzles set saved_at = null where id <> all($1)", [puzzles.map(({ id }) => id)]);
  for (const puzzle of puzzles) {
    const { rows } = await db.query(
      `insert into puzzles (id, pack, saved_at) values ($1, $2, now())
       on conflict (id) do update set saved_at = coalesce(puzzles.saved_at, excluded.saved_at)
         where puzzles.pack = excluded.pack returning 1`,
      [puzzle.id, puzzle],
    );
    if (!rows.length) throw new Error(`The database already has a different ${puzzle.id}. A changed puzzle needs a new ID.`);
  }
}
