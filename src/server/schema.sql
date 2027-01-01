create table if not exists puzzles (
  id text primary key,
  pack jsonb not null
);

-- When this puzzle joined the rotation. Null if it isn't in it, because a later save left it out or a day brought it here from a file.
alter table puzzles add column if not exists saved_at timestamptz;

create table if not exists daily_games (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  puzzle_id text not null references puzzles,
  judge_version text not null
);

-- Once the demo has shown a game's 10/10 rule, that rule can't score in it any more.
alter table daily_games add column if not exists perfect_example_shown boolean not null default false;

-- Play before real players have the link is a rehearsal. Its numbers must never be reported as theirs.
-- Null for a game that an earlier version opened, because that version didn't count everything.
alter table daily_games add column if not exists rehearsal boolean;

-- Readings the judge was sent that left no judgment, because the answer was missing, unusable or too late.
alter table daily_games add column if not exists unused_readings integer not null default 0;

-- An ID belongs to the first guest who sends it, even before it has a score.
create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references daily_games,
  guest_id uuid not null
);
create index if not exists guest_history on submissions (game_id, guest_id);

-- Guests waiting for someone else's reading have no claim of their own. A reload waits with them.
alter table submissions add column if not exists waiting_until timestamptz;

-- Why this submission has come back without a score: 'failed', 'over budget' or 'too many calls', once each.
alter table submissions add column if not exists refusals text[] not null default '{}';

create table if not exists surrenders (
  game_id uuid not null references daily_games,
  guest_id uuid not null,
  primary key (game_id, guest_id)
);

-- A link points at a finished game. It keeps no copy of a player's words.
create table if not exists shared_results (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references daily_games on delete cascade,
  guest_id uuid not null,
  included_try smallint check (included_try between 1 and 3),
  unique nulls not distinct (game_id, guest_id, included_try)
);

-- The sender's page saw the link copied. Nothing shows whether they sent it to anyone.
alter table shared_results add column if not exists copied boolean not null default false;

-- Guests who opened a friend's link before their first submission of the day. A score afterwards makes it a resulting game.
create table if not exists arrivals (
  game_id uuid not null references daily_games on delete cascade,
  guest_id uuid not null,
  primary key (game_id, guest_id)
);

-- Guests whose page said the budget was spent before they had finished.
create table if not exists turned_away (
  game_id uuid not null references daily_games on delete cascade,
  guest_id uuid not null,
  primary key (game_id, guest_id)
);

create table if not exists judgments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references daily_games,
  rule text not null,
  answer jsonb not null
);

-- Existing judgments all came from fixed-v1. Require the pinned version on new writes.
alter table judgments add column if not exists judge_version text not null default 'fixed-v1';
alter table judgments add column if not exists reading_ms integer;
alter table judgments alter column judge_version drop default;
alter table judgments drop constraint if exists judgments_game_id_rule_key;
create unique index if not exists judgment_per_rule on judgments (game_id, judge_version, rule);

-- A row claims one rule for one guest until the judge has read it and the try is
-- saved, because no transaction can stay open that long. Each guest has one
-- reading at a time, and so does each rule. A claim left by a crash expires.
create table if not exists pending_readings (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references daily_games,
  guest_id uuid not null,
  wording_hash bigint not null,
  expires_at timestamptz not null,
  unique (game_id, guest_id),
  unique (game_id, wording_hash)
);

create table if not exists scored_tries (
  id bigint generated always as identity primary key,
  submission_id uuid not null unique references submissions,
  judgment_id uuid not null references judgments,
  score smallint not null check (score between 0 and 10),
  allowed_in_error jsonb,
  banned_in_error jsonb
);

-- The situations this player has already reported. Nothing else shows who sent a report, so it must go when the try does.
alter table scored_tries add column if not exists reported text[] not null default '{}';

-- A score returned after midnight unlocks no verdicts to report, even on the last try.
alter table scored_tries add column if not exists score_only boolean not null default false;

-- How the player got this score. Each way takes its own time: 'fresh' if the judge read the rule for them, 'waited' if
-- it was already reading it, 'reused' if it had read it before and 'retried' if they had to send the rule again.
alter table scored_tries add column if not exists feedback_kind text
  check (feedback_kind in ('fresh', 'waited', 'reused', 'retried'));

-- From the press that submitted the rule until its score was on the page. Null if the page never said.
alter table scored_tries add column if not exists feedback_ms integer;

-- Whether this browser said it had a score from an earlier day of the same kind, a rehearsal or not.
alter table scored_tries add column if not exists played_before boolean not null default false;

-- One row, inserted by hand once for the whole project, opens the ledger. Its
-- entries are in paid_calls. Without the row no paid call starts, so an empty or
-- replaced database can't quietly grant another $20.
create table if not exists ledger (
  only_row boolean primary key default true check (only_row),
  opened_at timestamptz not null default now()
);

-- Amounts are millionths of a dollar. Prices are dollars per million tokens.
-- A null charge means the bill is unknown and the full reservation still counts.
create table if not exists paid_calls (
  id uuid primary key default gen_random_uuid(),
  allowance text not null check (allowance in ('testing', 'play')),
  model text not null,
  input_price double precision not null,
  output_price double precision not null,
  reserved bigint not null check (reserved > 0),
  charged bigint check (charged >= 0),
  reserved_at timestamptz not null default now()
);

-- How many paid calls each network has caused today. The network is a keyed hash
-- of the visitor's address. Cleanup runs even if there's never another paid call.
create table if not exists daily_calls (
  day date not null,
  network text not null,
  calls integer not null,
  primary key (day, network)
);
-- Newest first. Keep only the starts needed to limit one burst, and delete them with the daily count.
alter table daily_calls add column if not exists recent_starts timestamptz[] not null default '{}';

-- One day's counts, with no guest, link, rule, hash or verdict text. Older judgments have no timing.
create table if not exists daily_totals (
  day date primary key,
  players integer not null,
  submissions integer not null,
  tries integer not null,
  finishes integer not null,
  links integer not null,
  judgments integer not null,
  timed_judgments integer not null,
  reading_ms bigint not null
);

-- Nobody counted these for days saved by an earlier version, so there they stay null.
alter table daily_totals
  add column if not exists rehearsal boolean,
  add column if not exists judge_version text,
  add column if not exists puzzle_id text,
  add column if not exists returning_players integer,
  add column if not exists players_with_a_miss integer,
  add column if not exists players_who_revised integer,
  add column if not exists perfect_scores integer,
  add column if not exists revisions integer,
  add column if not exists failed_submissions integer,
  add column if not exists budget_refusals integer,
  add column if not exists network_refusals integer,
  add column if not exists turned_away integer,
  add column if not exists unused_readings integer,
  add column if not exists fresh_tries integer,
  add column if not exists waited_tries integer,
  add column if not exists retried_tries integer,
  add column if not exists fresh_feedback_ms integer[],
  add column if not exists waited_feedback_ms integer[],
  add column if not exists reused_feedback_ms integer[],
  add column if not exists retried_feedback_ms integer[],
  add column if not exists copied_links integer,
  add column if not exists arrivals integer,
  add column if not exists resulting_games integer;

-- Without this, the puzzle of those earlier days would count as fresh. Puzzles are never deleted, so a database that holds
-- only one has used it every day.
update daily_totals set puzzle_id = (select min(id) from puzzles having count(*) = 1) where puzzle_id is null;

-- One verdict a player disagreed with, copied so a reviewer can still check it once the day's game is deleted.
-- After that, nothing may lead back to the player. Don't add a guest, game, submission or judgment ID, or a time of day.
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  puzzle_id text not null,
  judge_version text not null,
  setting text not null,
  rule text not null,
  case_id text not null,
  situation text not null,
  verdict text not null,
  reason text not null,
  -- The reviewer's own reading. Until there is one, the report proves nothing about the judge.
  reference text check (reference in ('allowed', 'banned')),
  -- Guests who submit the same words share a judgment, so they question the same verdict.
  unique (day, puzzle_id, judge_version, rule, case_id)
);
