import type { Puzzle } from "../game/puzzle.ts";
import { loadPuzzle } from "./load-puzzle.ts";
import type { Connection } from "./postgres.ts";

export type DailyGame = { id: string; judgeVersion: string; pack: Puzzle };
const pacific = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" });

export async function dailyGame(db: Connection, day = pacific.format(new Date())): Promise<DailyGame | undefined> {
  const { rows } = await db.query<DailyGame>(
    `select g.id, g.judge_version as "judgeVersion", p.pack
       from daily_games g join puzzles p on p.id = g.puzzle_id where g.day = $1`,
    [day],
  );
  return rows[0];
}

/** Pin one puzzle for the day, even if the first visitors arrive together. */
export async function openToday(db: Connection): Promise<DailyGame> {
  const day = pacific.format(new Date());
  const game = await dailyGame(db, day);
  if (game) return game;

  const puzzle = loadPuzzle();
  await db.query("insert into puzzles (id, pack) values ($1, $2) on conflict do nothing", [puzzle.id, puzzle]);
  await db.query(
    "insert into daily_games (day, puzzle_id, judge_version) values ($1, $2, 'fixed-v1') on conflict do nothing",
    [day, puzzle.id],
  );
  const opened = await dailyGame(db, day);
  if (!opened) throw new Error("Could not open today's puzzle");
  return opened;
}
