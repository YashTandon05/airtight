import { randomUUID } from "node:crypto";
import { z } from "zod";
import { checkRule } from "../game/rule.ts";
import { scoreAnswer } from "../game/score.ts";
import { dailyGame, openToday } from "./daily.ts";
import { demoView, type DemoResult } from "./demo.ts";
import { transaction, type Connection } from "./postgres.ts";

type ScoredTry = { rule: string } & DemoResult;
export type Progress = { triesLeft: number; history: ScoredTry[] };

const guestId = z.uuidv4().toLowerCase();

async function progress(db: Connection, gameId: string, guest?: string): Promise<Progress> {
  if (!guest) return { triesLeft: 3, history: [] };
  const { rows } = await db.query<ScoredTry>(
    `select j.rule, t.score, t.allowed_in_error as "allowedInError", t.banned_in_error as "bannedInError"
       from submissions s join scored_tries t on t.submission_id = s.id
       join judgments j on j.id = t.judgment_id
      where s.game_id = $1 and s.guest_id = $2 order by t.id`,
    [gameId, guest],
  );
  return { triesLeft: rows.some((entry) => entry.score === 10) ? 0 : 3 - rows.length, history: rows };
}

export function openGame(cookie?: string) {
  const guest = guestId.safeParse(cookie).data;
  return transaction(async (db) => {
    const game = await openToday(db);
    return { gameId: game.id, ...demoView(game.pack), progress: await progress(db, game.id, guest) };
  });
}

export function submitRule(gameId: string, rule: string, cookie?: string) {
  const guest = guestId.safeParse(cookie).data ?? randomUUID();
  return transaction(async (db) => {
    const game = await dailyGame(db);
    if (!game || game.id !== gameId) return { error: "This game has ended. Refresh for today's puzzle.", status: 409 };
    const { cases, examples, winning, bannedForms } = game.pack;
    const { problem } = checkRule(rule, bannedForms);
    if (problem) return { error: problem, status: 400 };
    // Check the remaining tries and write the score under the same guest lock.
    await db.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [gameId, guest]);
    const current = await progress(db, gameId, guest);
    if (!current.triesLeft) {
      return { error: "You've finished today's puzzle.", status: 409 };
    }
    const fixed = [...examples, winning].find((entry) => entry.rule === rule);
    if (!fixed) return { error: "No fixed reading matches this wording. No try used.", status: 422 };
    const result = scoreAnswer(cases, fixed.judgment);
    if (result.status === "rejected") return { error: "This rule couldn't be scored. No try used.", status: 503 };

    await db.query(
      "insert into judgments (game_id, rule, answer) values ($1, $2, $3) on conflict (game_id, rule) do nothing",
      [gameId, rule, fixed.judgment],
    );
    await db.query(
      `with submitted as (
         insert into submissions (game_id, guest_id) values ($1, $2) returning id
       )
       insert into scored_tries (submission_id, judgment_id, score, allowed_in_error, banned_in_error)
       select submitted.id, j.id, $4, $5, $6 from submitted, judgments j
        where j.game_id = $1 and j.rule = $3`,
      [gameId, guest, rule, result.score, result.allowedInError, result.bannedInError],
    );
    return { guest, progress: await progress(db, gameId, guest) };
  });
}
