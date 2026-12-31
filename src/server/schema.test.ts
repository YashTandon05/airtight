import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, expect, test } from "vitest";

// Every other test starts with an empty database, so only this one sees what a change does to the live one. That can be at any
// version `main` has had since we set it up. Git has them all, but a shallow clone needs `git fetch --unshallow` first.
const FILE = "src/server/schema.sql";
const FIRST_LIVE = "dd158d0";
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const onMain = git("log", "--first-parent", "--reverse", "--format=%h", `${FIRST_LIVE}..origin/main`, "--", FILE).split("\n").filter(Boolean);
const current = readFileSync(FILE, "utf8");
const versions = [...[FIRST_LIVE, ...onMain].map((commit) => [commit, git("show", `${commit}:${FILE}`)]), ["this version", current]];

// A row for each table, because some changes only work on empty ones. A new table needs a row here too.
const seeds: Record<string, string> = {
  puzzles: "insert into puzzles values ('practice', '{}')",
  daily_games: "insert into daily_games (day, puzzle_id, judge_version) values ('2026-12-27', 'practice', 'fixed-v1')",
  submissions: "insert into submissions (game_id, guest_id) select id, gen_random_uuid() from daily_games",
  surrenders: "insert into surrenders select game_id, guest_id from submissions",
  shared_results: "insert into shared_results (game_id, guest_id) select game_id, guest_id from submissions",
  arrivals: "insert into arrivals select game_id, guest_id from submissions",
  turned_away: "insert into turned_away select game_id, guest_id from submissions",
  judgments: "insert into judgments (game_id, rule, answer, judge_version) select id, 'Take one.', '{}', 'fixed-v1' from daily_games",
  pending_readings: "insert into pending_readings (game_id, guest_id, wording_hash, expires_at) select game_id, guest_id, 1, now() from submissions",
  scored_tries: "insert into scored_tries (submission_id, judgment_id, score) select s.id, j.id, 7 from submissions s, judgments j",
  ledger: "insert into ledger default values",
  paid_calls: "insert into paid_calls (allowance, model, input_price, output_price, reserved, charged) values ('testing', 'gpt-6-luna', 1, 6, 20000, 327)",
  daily_calls: "insert into daily_calls values ('2026-12-27', 'network', 3)",
  daily_totals: "insert into daily_totals values ('2026-12-26', 1, 1, 1, 0, 0, 1, 1, 900)",
  reports: `insert into reports (day, puzzle_id, judge_version, setting, rule, case_id, situation, verdict, reason)
    values ('2026-12-26', 'practice', 'fixed-v1', 'A hall', 'Take one.', 'u01', 'Ana takes one.', 'allowed', 'One is allowed.')`,
};

const db = new PGlite("memory://");
afterAll(() => db.close());
const startWith = (schema: string) => db.exec(`drop schema public cascade; create schema public; ${schema}`);

async function lines(sql: string) {
  return (await db.query<{ line: string }>(sql)).rows.map(({ line }) => line);
}

const tables = () => lines("select table_name as line from information_schema.tables where table_schema = 'public'");

/** What's saved in each table. */
async function rows() {
  const saved: Record<string, unknown[]> = {};
  for (const table of await tables()) saved[table] = (await db.query(`select * from ${table}`)).rows;
  return saved;
}

/** Every column, constraint and index. */
const structure = () => lines(`
  select concat_ws(' ', table_name, column_name, udt_name, is_nullable, column_default) as line
    from information_schema.columns where table_schema = 'public'
  union all select concat_ws(' ', conrelid::regclass, conname, pg_get_constraintdef(oid))
    from pg_constraint where connamespace = 'public'::regnamespace
  union all select indexdef from pg_indexes where schemaname = 'public'
  order by 1`);

test.each(versions)("a database at %s keeps its rows and ends up with the tables a new one gets", async (_, schema) => {
  await startWith(schema);
  const old = await tables();
  for (const [table, seed] of Object.entries(seeds)) if (old.includes(table)) await db.exec(seed);
  const before = await rows();
  expect(Object.keys(before).filter((table) => !before[table].length), "Tables with no row in `seeds`").toEqual([]);

  await db.exec(current);
  await db.exec(current); // Nobody has to remember whether it's been applied.
  // Older totals didn't name their puzzle. While the database holds only one, it must have been that one.
  expect(await rows()).toMatchObject({ ...before, daily_totals: [{ ...before.daily_totals[0] as object, puzzle_id: "practice" }] });

  const upgraded = await structure();
  await startWith(current);
  expect(upgraded).toEqual(await structure());
});
