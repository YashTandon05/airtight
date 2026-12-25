import { z } from "zod";
import { bestScore, type Progress, type ScoredTry } from "../game/progress.ts";
import { checkRule } from "../game/rule.ts";
import { answerSchema, scoreAnswer } from "../game/score.ts";
import { dailyGame, openToday, type DailyGame } from "./daily.ts";
import { demoView } from "./demo.ts";
import { transaction, type Connection } from "./postgres.ts";

export const playRequest = z.union([
  z.strictObject({ gameId: z.uuidv4(), submissionId: z.uuidv4().toLowerCase(), rule: z.string() }),
  z.strictObject({ gameId: z.uuidv4(), confirmGiveUp: z.literal(true) }),
  z.strictObject({ gameId: z.uuidv4(), revealExample: z.literal(true) }),
]);
export type PlayRequest = z.infer<typeof playRequest>;

type SavedTry = ScoredTry & { submissionId: string; surrendered: boolean; answer: unknown };

async function savedTries(db: Connection, game: DailyGame, guest?: string): Promise<SavedTry[]> {
  if (!guest) return [];
  const { rows } = await db.query<SavedTry>(
    `select s.id as "submissionId", j.rule, j.answer, t.score,
            t.allowed_in_error as "allowedInError", t.banned_in_error as "bannedInError",
            g.guest_id is not null as surrendered
       from submissions s join scored_tries t on t.submission_id = s.id
       join judgments j on j.id = t.judgment_id
       left join surrenders g on g.game_id = s.game_id and g.guest_id = s.guest_id
      where s.game_id = $1 and s.guest_id = $2 order by t.id`,
    [game.id, guest],
  );
  return rows;
}

function progress(game: DailyGame, rows: SavedTry[]): Progress {
  const history = rows.map(({ rule, score, allowedInError, bannedInError }) => ({
    rule, score, allowedInError, bannedInError,
  }));
  const best = bestScore(history);
  if (history.length < 3 && best !== 10 && !rows[0]?.surrendered) {
    return { triesLeft: 3 - history.length, history };
  }

  // Show the first tied best rule, using the judgment that earned the score.
  const bestIndex = history.findIndex((entry) => entry.score === best);
  const { verdicts } = answerSchema.parse(rows[bestIndex].answer);
  const cases = game.pack.cases.map(({ id, situation, target }) => {
    const { verdict, reason } = verdicts.find((entry) => entry.caseId === id)!;
    return { situation, target, verdict, reason };
  });
  return { triesLeft: 0, history, finish: { bestIndex, cases } };
}

async function loadProgress(db: Connection, game: DailyGame, guest?: string) {
  return progress(game, await savedTries(db, game, guest));
}

export function openGame(guest?: string) {
  return transaction(async (db) => {
    const game = await openToday(db);
    return { gameId: game.id, ...demoView(game.pack), progress: await loadProgress(db, game, guest) };
  });
}

async function judgeRule(db: Connection, game: DailyGame, rule: string) {
  // Wait for any other guest judging this wording to commit before looking it up.
  // The bigint lock space is separate from the guest lock's pair of integers.
  const key = [game.id, game.judgeVersion, rule];
  await db.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [JSON.stringify(key)]);
  const { rows: [saved] } = await db.query<{ id: string; judgment: unknown }>(
    "select id, answer as judgment from judgments where game_id = $1 and judge_version = $2 and rule = $3",
    key,
  );
  const { cases, examples, winning } = game.pack;
  const reading = saved ?? [...examples, winning].find((entry) => entry.rule === rule);
  if (!reading) return { error: "No fixed reading matches this wording. No try used.", status: 422 };
  const result = scoreAnswer(cases, reading.judgment);
  if (result.status === "rejected") return { error: "This rule couldn't be scored. No try used.", status: 503 };
  if (saved) return { judgmentId: saved.id, result };

  const { rows: [created] } = await db.query<{ id: string }>(
    "insert into judgments (game_id, judge_version, rule, answer) values ($1, $2, $3, $4) returning id",
    [...key, reading.judgment],
  );
  return { judgmentId: created.id, result };
}

export function playGame(guest: string, action: PlayRequest) {
  return transaction(async (db) => {
    const { gameId } = action;
    const game = await dailyGame(db);
    if (!game || game.id !== gameId) return { error: "This game has ended. Refresh for today's puzzle.", status: 409 };
    // A score and a surrender must never race past the same remaining try.
    await db.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [gameId, guest]);
    const tries = await savedTries(db, game, guest);
    const current = progress(game, tries);
    if ("submissionId" in action) {
      const prior = tries.find((entry) => entry.submissionId === action.submissionId);
      if (prior) {
        if (prior.rule !== action.rule) return { error: "That submission used different wording.", status: 409 };
        return { data: current };
      }
    }
    const { cases, winning, bannedForms } = game.pack;
    if ("revealExample" in action) {
      if (!current.finish) return { error: "Finish before revealing the example.", status: 409 };
      const example = scoreAnswer(cases, winning.judgment);
      if (example.status !== "scored" || example.score !== 10) {
        return { error: "The example couldn't be verified.", status: 503 };
      }
      return { data: { rule: winning.rule } };
    }
    if (!current.triesLeft) {
      return { error: "You've finished today's puzzle.", status: 409 };
    }
    if ("confirmGiveUp" in action) {
      if (!current.history.length) return { error: "Score a try before giving up.", status: 409 };
      await db.query("insert into surrenders (game_id, guest_id) values ($1, $2)", [gameId, guest]);
      return { data: await loadProgress(db, game, guest) };
    }

    const { rule, submissionId } = action;
    const { problem } = checkRule(rule, bannedForms);
    if (problem) return { error: problem, status: 400 };

    // Claim the ID before a conflicting request can create a shared judgment.
    const submitted = await db.query(
      `insert into submissions (id, game_id, guest_id) values ($1, $2, $3)
       on conflict (id) do nothing returning id`,
      [submissionId, gameId, guest],
    );
    if (!submitted.rows.length) return { error: "That submission ID is already in use.", status: 409 };
    const judgment = await judgeRule(db, game, rule);
    if (judgment.error !== undefined) {
      // Leave the ID available for another delivery if this one couldn't score.
      await db.query("delete from submissions where id = $1", [submissionId]);
      return judgment;
    }
    const { judgmentId, result } = judgment;
    await db.query(
      `insert into scored_tries (submission_id, judgment_id, score, allowed_in_error, banned_in_error)
       values ($1, $2, $3, $4, $5)`,
      [submissionId, judgmentId, result.score, result.allowedInError, result.bannedInError],
    );
    return { data: await loadProgress(db, game, guest) };
  });
}
