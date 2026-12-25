create table if not exists puzzles (
  id text primary key,
  pack jsonb not null
);

create table if not exists daily_games (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  puzzle_id text not null references puzzles,
  judge_version text not null
);

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references daily_games,
  guest_id uuid not null
);
create index if not exists guest_history on submissions (game_id, guest_id);

create table if not exists surrenders (
  game_id uuid not null references daily_games,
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
alter table judgments alter column judge_version drop default;
alter table judgments drop constraint if exists judgments_game_id_rule_key;
create unique index if not exists judgment_per_rule on judgments (game_id, judge_version, rule);

create table if not exists scored_tries (
  id bigint generated always as identity primary key,
  submission_id uuid not null unique references submissions,
  judgment_id uuid not null references judgments,
  score smallint not null check (score between 0 and 10),
  allowed_in_error jsonb,
  banned_in_error jsonb
);
