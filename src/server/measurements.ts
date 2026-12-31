import { z } from "zod";
import { shareChoice } from "../game/share.ts";
import { currentGame } from "./daily.ts";
import { isOutOfBudget } from "./judge.ts";
import { transaction, type Connection } from "./postgres.ts";
import { playCosts, type Cost } from "./spending.ts";

/** What only the page can see. It has no room for a player's words or a link. */
export const measurementRequest = z.union([
  z.strictObject({ submissionId: z.uuidv4().toLowerCase(), feedbackMs: z.int32().min(0) }),
  z.strictObject({ gameId: z.uuidv4(), copied: shareChoice }),
  z.strictObject({ gameId: z.uuidv4(), turnedAway: z.literal(true) }),
]);
export type MeasurementRequest = z.infer<typeof measurementRequest>;

/** Says whether this guest has the score, the link or the spent budget that their page reports. */
export async function recordMeasurement(guest: string, request: MeasurementRequest) {
  const record = async (sql: string, values: unknown[]) => (await transaction((db) => db.query(sql, values))).rows.length > 0;
  if ("submissionId" in request) {
    return record(
      // A reload can show the same score again. Only the first time counts.
      `update scored_tries t set feedback_ms = coalesce(t.feedback_ms, $3)
         from submissions s where s.id = t.submission_id and s.id = $1 and s.guest_id = $2 returning 1`,
      [request.submissionId, guest, request.feedbackMs],
    );
  }
  const { gameId } = request;
  if ("copied" in request) {
    return record(
      `update shared_results set copied = true
        where game_id = $1 and guest_id = $2 and included_try is not distinct from $3 returning 1`,
      [gameId, guest, request.copied === "scores" ? null : request.copied],
    );
  }
  const game = await currentGame(gameId);
  if ("error" in game || !await isOutOfBudget(game)) return false;
  await transaction((db) => db.query("insert into turned_away (game_id, guest_id) values ($1, $2) on conflict do nothing", [gameId, guest]));
  return true;
}

/** One day's counts, named after the columns of daily_totals. */
type Counts = {
  day: string;
  /** Whether it was played before real players had the link. */
  rehearsal: boolean;
  judge_version: string;
  puzzle_id: string | null;
  players: number;
  /** Players whose browser had a score on an earlier day. */
  returning_players: number;
  players_with_a_miss: number;
  players_who_revised: number;
  finishes: number;
  perfect_scores: number;
  submissions: number;
  /** Submissions that came back without a score at least once, by why. A retry may have scored since. */
  failed_submissions: number;
  budget_refusals: number;
  network_refusals: number;
  /** Other guests whose page said the budget was spent before they had finished. */
  turned_away: number;
  tries: number;
  revisions: number;
  /** Tries by how their score arrived. The rest reused a saved judgment. */
  fresh_tries: number;
  waited_tries: number;
  retried_tries: number;
  /** How long each score took to appear, shortest first. A try is missing if its page never said. */
  fresh_feedback_ms: number[];
  waited_feedback_ms: number[];
  reused_feedback_ms: number[];
  retried_feedback_ms: number[];
  links: number;
  copied_links: number;
  arrivals: number;
  resulting_games: number;
  judgments: number;
  /** Readings the judge was sent that left no judgment. */
  unused_readings: number;
  timed_judgments: number;
  reading_ms: number;
};
export type MeasuredDay = Counts & {
  /** Whether its games are still saved, so the counts can change. */
  open: boolean;
  cost: Cost;
};

/** How long each of a day's scores took to appear, however it arrived. */
export const feedbackTimes = (day: Counts) =>
  [day.fresh_feedback_ms, day.waited_feedback_ms, day.reused_feedback_ms, day.retried_feedback_ms].flat();

const times = (kind: string) => `
  coalesce(array_agg(feedback_ms order by feedback_ms) filter (where feedback_kind = '${kind}' and feedback_ms is not null), '{}')
    as ${kind}_feedback_ms`;

// Counts the saved game whose ID is $1.
const counts = `
  with tries as (
    select s.guest_id, t.score, t.feedback_kind, t.feedback_ms, t.played_before,
           t.judgment_id <> lag(t.judgment_id) over (partition by s.guest_id order by t.id) as revised
      from submissions s join scored_tries t on t.submission_id = s.id
     where s.game_id = $1
  ), players as (
    select guest_id, count(*) as tries, min(score) as worst, max(score) as best,
           bool_or(revised) as revised, bool_or(played_before) as played_before
      from tries group by guest_id
  )
  select g.day, g.rehearsal, g.judge_version, g.puzzle_id, g.unused_readings, p.*, s.*, b.*, t.*, l.*, a.*, j.*
    from daily_games g
   cross join (
     select count(*) as players,
            count(*) filter (where played_before) as returning_players,
            count(*) filter (where worst < 10) as players_with_a_miss,
            count(*) filter (where revised) as players_who_revised,
            count(*) filter (where tries = 3 or best = 10 or guest_id in (select guest_id from surrenders where game_id = $1)) as finishes,
            count(*) filter (where best = 10) as perfect_scores
       from players) p
   cross join (
     select count(*) as submissions,
            count(*) filter (where 'failed' = any(refusals)) as failed_submissions,
            count(*) filter (where 'over budget' = any(refusals)) as budget_refusals,
            count(*) filter (where 'too many calls' = any(refusals)) as network_refusals
       from submissions where game_id = $1) s
   cross join (
     select count(*) as turned_away from turned_away
      where game_id = $1 and guest_id not in (select guest_id from submissions where game_id = $1 and 'over budget' = any(refusals))) b
   cross join (
     select count(*) as tries, count(*) filter (where revised) as revisions,
            count(*) filter (where feedback_kind = 'fresh') as fresh_tries,
            count(*) filter (where feedback_kind = 'waited') as waited_tries,
            count(*) filter (where feedback_kind = 'retried') as retried_tries,
            ${["fresh", "waited", "reused", "retried"].map(times).join(", ")}
       from tries) t
   cross join (select count(*) as links, count(*) filter (where copied) as copied_links from shared_results where game_id = $1) l
   cross join (
     select count(*) as arrivals, count(*) filter (where guest_id in (select guest_id from players)) as resulting_games
       from arrivals where game_id = $1) a
   cross join (
     select count(*) as judgments, count(reading_ms) as timed_judgments, coalesce(sum(reading_ms), 0) as reading_ms
       from judgments where game_id = $1) j
   where g.id = $1`;

/** Every measured day, oldest first, and what play cost on any day that has no measurements. */
export function measurements() {
  return transaction(async (db) => {
    // Read one snapshot, so a cleanup in between can't take a day out of both lists.
    await db.query("set transaction isolation level repeatable read, read only");
    // As JSON, a date stays a date and a count stays a number, whichever driver reads it.
    const { rows: saved } = await db.query<{ day: Counts }>(
      "select to_jsonb(daily_totals) as day from daily_totals where rehearsal is not null order by day",
    );
    const { rows: games } = await db.query<{ id: string }>("select id from daily_games where rehearsal is not null order by day");
    // A bill can arrive after its day was saved, so the ledger is always read as it is now.
    const costs = new Map((await playCosts(db)).map(({ day, ...cost }) => [day, cost]));
    const withCost = (day: Counts, open: boolean): MeasuredDay => {
      const cost = costs.get(day.day) ?? { calls: 0, charged: 0, unconfirmed: 0, held: 0 };
      costs.delete(day.day);
      return { ...day, open, cost };
    };
    const days = saved.map(({ day }) => withCost(day, false));
    for (const { id } of games) {
      const { rows: [{ day }] } = await db.query<{ day: Counts }>(`select to_jsonb(counts) as day from (${counts}) counts`, [id]);
      days.push(withCost(day, true));
    }
    return { days, unmeasured: [...costs].map(([day, cost]) => ({ day, ...cost })) };
  });
}

/** Keeps a day's counts before its games are deleted. */
export function saveTotals(db: Connection, gameId: string) {
  // Filled in by name, so no count can land in another one's column.
  return db.query(
    `insert into daily_totals select kept.*
       from (${counts}) counts cross join jsonb_populate_record(null::daily_totals, to_jsonb(counts)) kept`,
    [gameId],
  );
}
