import { pacificDay } from "./daily.ts";
import type { Connection } from "./postgres.ts";

// An open page may still report a verdict for an hour. Subtract elapsed time
// before taking the Pacific date, so neither clock change shifts midnight.
const REPORT_WINDOW_MS = 60 * 60 * 1000;

/** Run inside one transaction. A report has its own copy and billing has no daily reset. */
export async function clearExpiredGames(db: Connection) {
  const cutoff = pacificDay(new Date(Date.now() - REPORT_WINDOW_MS));
  const { rows } = await db.query<{ id: string; day: string }>(
    "select id, day::text from daily_games where day < $1 order by day for update skip locked", [cutoff],
  );
  for (const { id, day } of rows) {
    await db.query(
      `with players as (
         select s.guest_id, count(*) as tries, max(t.score) as best
           from submissions s join scored_tries t on t.submission_id = s.id
          where s.game_id = $1 group by s.guest_id
       )
       insert into daily_totals (day, players, submissions, tries, finishes, links, judgments, timed_judgments, reading_ms)
       select $2, (select count(*) from players),
              (select count(*) from submissions where game_id = $1),
              (select coalesce(sum(tries), 0) from players),
              (select count(*) from players p left join surrenders s on s.game_id = $1 and s.guest_id = p.guest_id
                where p.tries = 3 or p.best = 10 or s.guest_id is not null),
              (select count(*) from shared_results where game_id = $1),
              count(*), count(reading_ms), coalesce(sum(reading_ms), 0)
         from judgments where game_id = $1`,
      [id, day],
    );
    await db.query("delete from scored_tries where submission_id in (select id from submissions where game_id = $1)", [id]);
    await db.query("delete from submissions where game_id = $1", [id]);
    await db.query("delete from judgments where game_id = $1", [id]);
    await db.query("delete from surrenders where game_id = $1", [id]);
    await db.query("delete from pending_readings where game_id = $1", [id]);
    await db.query("delete from daily_games where id = $1", [id]); // Also deletes shared_results.
  }
  await db.query("delete from daily_calls where day < $1", [cutoff]);
}
