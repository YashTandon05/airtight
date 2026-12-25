import { checkRule } from "../game/rule.ts";
import { answerSchema, scoreAnswer, type ScoreFeedback, type Verdict } from "../game/score.ts";
import { dailyGame, openToday, type DailyGame } from "./daily.ts";
import { demoView } from "./demo.ts";
import { transaction, type Connection } from "./postgres.ts";

type ScoredTry = { rule: string } & ScoreFeedback;
type CaseResult = { situation: string; target: Verdict; verdict: Verdict; reason: string };
export type Progress = {
  triesLeft: number;
  history: ScoredTry[];
  finish?: { bestIndex: number; cases: CaseResult[] };
};
export type PlayAction = { rule: string } | { confirmGiveUp: true } | { revealExample: true };

async function progress(db: Connection, game: DailyGame, guest?: string): Promise<Progress> {
  if (!guest) return { triesLeft: 3, history: [] };
  const { rows } = await db.query<ScoredTry & { surrendered: boolean; answer: unknown }>(
    `select j.rule, j.answer, t.score, t.allowed_in_error as "allowedInError", t.banned_in_error as "bannedInError",
            g.guest_id is not null as surrendered
       from submissions s join scored_tries t on t.submission_id = s.id
       join judgments j on j.id = t.judgment_id
       left join surrenders g on g.game_id = s.game_id and g.guest_id = s.guest_id
      where s.game_id = $1 and s.guest_id = $2 order by t.id`,
    [game.id, guest],
  );
  const history = rows.map(({ rule, score, allowedInError, bannedInError }) => ({
    rule, score, allowedInError, bannedInError,
  }));
  const bestScore = Math.max(...history.map((entry) => entry.score));
  if (history.length < 3 && bestScore !== 10 && !rows[0]?.surrendered) {
    return { triesLeft: 3 - history.length, history };
  }

  // Show the first tied best rule, using the judgment that earned the score.
  const bestIndex = history.findIndex((entry) => entry.score === bestScore);
  const { verdicts } = answerSchema.parse(rows[bestIndex].answer);
  const cases = game.pack.cases.map(({ id, situation, target }) => {
    const { verdict, reason } = verdicts.find((entry) => entry.caseId === id)!;
    return { situation, target, verdict, reason };
  });
  return { triesLeft: 0, history, finish: { bestIndex, cases } };
}

export function openGame(guest?: string) {
  return transaction(async (db) => {
    const game = await openToday(db);
    return { gameId: game.id, ...demoView(game.pack), progress: await progress(db, game, guest) };
  });
}

export function playGame(guest: string, action: PlayAction & { gameId: string }) {
  return transaction(async (db) => {
    const { gameId } = action;
    const game = await dailyGame(db);
    if (!game || game.id !== gameId) return { error: "This game has ended. Refresh for today's puzzle.", status: 409 };
    // A score and a surrender must never race past the same remaining try.
    await db.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [gameId, guest]);
    const current = await progress(db, game, guest);
    const { cases, examples, winning, bannedForms } = game.pack;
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
      return { data: await progress(db, game, guest) };
    }

    const { rule } = action;
    const { problem } = checkRule(rule, bannedForms);
    if (problem) return { error: problem, status: 400 };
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
    return { data: await progress(db, game, guest) };
  });
}
