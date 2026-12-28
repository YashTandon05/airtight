import { pacificDay } from "./daily.ts";
import { saveTotals } from "./measurements.ts";
import type { Connection } from "./postgres.ts";

// An open page may still report a verdict for an hour. Subtract elapsed time
// before taking the Pacific date, so neither clock change shifts midnight.
const REPORT_WINDOW_MS = 60 * 60 * 1000;

/** Run inside one transaction. A report has its own copy and billing has no daily reset. */
export async function clearExpiredGames(db: Connection) {
  const cutoff = pacificDay(new Date(Date.now() - REPORT_WINDOW_MS));
  const { rows } = await db.query<{ id: string }>(
    "select id from daily_games where day < $1 order by day for update skip locked", [cutoff],
  );
  for (const { id } of rows) {
    await saveTotals(db, id);
    await db.query("delete from scored_tries where submission_id in (select id from submissions where game_id = $1)", [id]);
    await db.query("delete from submissions where game_id = $1", [id]);
    await db.query("delete from judgments where game_id = $1", [id]);
    await db.query("delete from surrenders where game_id = $1", [id]);
    await db.query("delete from pending_readings where game_id = $1", [id]);
    await db.query("delete from daily_games where id = $1", [id]); // Also deletes shared_results, arrivals and turned_away.
  }
  await db.query("delete from daily_calls where day < $1", [cutoff]);
}
