// Prints what the database holds: `npm run status`. It names puzzles and judges but no player's words, and it changes nothing.
// With `.env.live` it reads the live database, and otherwise the one `npm run dev` uses.
import { transaction, type Connection } from "../src/server/postgres.ts";
import { budgetLeft, type Allowance } from "../src/server/spending.ts";
import { fail, finish } from "./command.ts";
import { dollars, plural } from "./format.ts";

try {
  finish([
    ["Database", process.env.DATABASE_URL ? "the server in DATABASE_URL" : "the local one that `npm run dev` uses"],
    ...await transaction(games),
    ["Testing money", await money("testing")],
    ["Play money", await money("play")],
    ["Reports to review", await transaction(waitingReports)],
  ].map(([label, text]) => `${label.padEnd(18)} ${text}`).join("\n"));
} catch (error) {
  fail(error);
}

async function games(db: Connection) {
  const { rows: [saved] } = await db.query<{ id: string; at: string }>(
    `select id, to_char(saved_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD HH24:MI') as at
       from puzzles where saved_at is not null order by saved_at desc limit 1`,
  );
  const { rows: open } = await db.query<{ day: string; puzzle: string; judge: string; rehearsal: boolean | null; tries: number }>(
    `select day::text, puzzle_id as puzzle, judge_version as judge, rehearsal, (
       select count(*)::int from scored_tries join submissions s on s.id = submission_id where s.game_id = g.id
     ) as tries from daily_games g order by day`,
  );
  const { rows: [{ cleaned }] } = await db.query<{ cleaned: string | null }>("select max(day)::text as cleaned from daily_totals");
  const days = open.map(({ day, puzzle, judge, rehearsal, tries }) =>
    `${day} with ${puzzle}, judged by ${judge}: ${tries} ${tries === 1 ? "try" : "tries"} ${rehearsal === false ? "by real players" : "in a rehearsal"}`);
  return [
    ["Saved puzzle", saved ? `${saved.id}, for new days since ${saved.at} Pacific` : "none"],
    ...(days.length ? days : ["none"]).map((day) => ["Open day", day]),
    ["Last cleaned up", cleaned ?? "none yet"],
  ];
}

async function money(allowance: Allowance) {
  const { rows: [{ calls, charged, unconfirmed }] } = await transaction((db) => db.query<{ calls: number; charged: number; unconfirmed: number }>(
    `select count(*)::int as calls, coalesce(sum(charged), 0)::float8 as charged, (count(*) - count(charged))::int as unconfirmed
       from paid_calls where allowance = $1`,
    [allowance],
  ));
  return `${dollars(charged)} for ${plural(calls, "call")}${unconfirmed ? ` (${unconfirmed} unconfirmed)` : ""}, ${dollars(await budgetLeft(allowance))} left`;
}

async function waitingReports(db: Connection) {
  const { rows: [{ reports }] } = await db.query<{ reports: number }>("select count(*)::int as reports from reports where reference is null");
  return String(reports);
}
