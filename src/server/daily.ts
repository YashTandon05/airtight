import type { Puzzle } from "../game/puzzle.ts";
import { transaction, type Connection } from "./postgres.ts";
import { nextPuzzle } from "./rotation.ts";

export type DailyGame = {
  id: string; day: string; judgeVersion: string; pack: Puzzle; perfectExampleShown: boolean; rehearsal: boolean | null; resetAt: number;
};
/** What the browser is told when the server turns a request down. The reason is only counted. */
export type Refusal = { error: string; status: number; reason?: "failed" | "over budget" | "too many calls"; retryAfter?: number };

const pacific = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" });
export const pacificDay = (time = new Date()) => pacific.format(time);

const games = `
  select g.id, g.day::text, g.judge_version as "judgeVersion", p.pack, g.perfect_example_shown as "perfectExampleShown", g.rehearsal,
         extract(epoch from ((g.day + 1)::timestamp at time zone 'America/Los_Angeles'))::float8 * 1000 as "resetAt"
    from daily_games g join puzzles p on p.id = g.puzzle_id`;

export async function dailyGame(db: Connection, day = pacificDay()): Promise<DailyGame | undefined> {
  const { rows } = await db.query<DailyGame>(`${games} where g.day = $1`, [day]);
  return rows[0];
}

export const gameEnded: Refusal = { error: "This game has ended. Refresh for today's puzzle.", status: 409 };

/** Throw inside a transaction so a write blocked across reset rolls back. */
export class DailyReset extends Error {}

export function requireActiveGame(resetAt: number) {
  if (Date.now() >= resetAt) throw new DailyReset();
}

/** The game a page was opened for, unless it was left open past midnight. */
export async function currentGame(gameId: string): Promise<DailyGame | Refusal> {
  const game = await transaction((db) => dailyGame(db));
  return game?.id === gameId && Date.now() < game.resetAt ? game : gameEnded;
}

/** The game a page was opened for, even past midnight, for as long as it's saved. */
export async function savedGame(gameId: string): Promise<DailyGame | Refusal> {
  const { rows } = await transaction((db) => db.query<DailyGame>(`${games} where g.id = $1`, [gameId]));
  return rows[0] ?? gameEnded;
}

/** Whether a browser's last score came on an earlier day like this one. Rehearsing doesn't make a real player a returning one. */
export async function playedBefore(db: Connection, { day, rehearsal }: DailyGame, lastPlayed?: string) {
  if (!lastPlayed || lastPlayed >= day) return false;
  const { rows } = await db.query(
    `select 1 from (select day, rehearsal from daily_totals union all select day, rehearsal from daily_games) days
      where day = $1 and rehearsal = $2`,
    [lastPlayed, rehearsal],
  );
  return rows.length > 0;
}

/** Setting this says that real players have the link. Until then, whoever plays is rehearsing. */
const realPlayers = () => process.env.AIRTIGHT_REAL_PLAYERS === "1";

/** Pin one puzzle for the day, even if the first visitors arrive together. */
export async function openToday(db: Connection, judgeVersion: string): Promise<DailyGame> {
  const day = pacificDay();
  const game = await dailyGame(db, day);
  if (game) {
    // Someone may have opened the page from a server without the setting. That isn't play yet.
    if (game.rehearsal && realPlayers()) {
      await db.query("update daily_games set rehearsal = false where id = $1 and not exists (select 1 from submissions where game_id = $1)", [game.id]);
    }
    return game;
  }

  const puzzle = await nextPuzzle(db);
  await db.query("insert into puzzles (id, pack) values ($1, $2) on conflict do nothing", [puzzle.id, puzzle]);
  await db.query(
    "insert into daily_games (day, puzzle_id, judge_version, rehearsal) values ($1, $2, $3, $4) on conflict do nothing",
    [day, puzzle.id, judgeVersion, !realPlayers()],
  );
  const opened = await dailyGame(db, day);
  if (!opened) throw new Error("Could not open today's puzzle");
  return opened;
}
