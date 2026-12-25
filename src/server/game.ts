import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { bestScore, type Progress, type ScoredTry } from "../game/progress.ts";
import { checkRule } from "../game/rule.ts";
import { answerSchema, scoreAnswer } from "../game/score.ts";
import { currentGame, openToday, type DailyGame, type Refusal } from "./daily.ts";
import { demoView } from "./demo.ts";
import { judges, judgmentOrClaim, letGo, readRule } from "./judge.ts";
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

export async function openGame(guest?: string) {
  const { game, progress } = await transaction(async (db) => {
    const game = await openToday(db);
    return { game, progress: await loadProgress(db, game, guest) };
  });
  const outOfBudget = await judges[game.judgeVersion].outOfBudget(game);
  return { gameId: game.id, ...demoView(game.pack), progress, outOfBudget };
}

const POLL_MS = 250;
type Reply = { data: Progress | { rule: string } } | Refusal;
/** An unjudged rule comes with a claim when this request is the one that should have it read. */
type Turn = Reply | { unjudged: string; claim?: string };

export async function playGame(guest: string, network: string, action: PlayRequest): Promise<Reply> {
  // Accepting a request settles its date. A reading that ends after midnight still belongs to this game.
  const game = await currentGame(action.gameId);
  if ("error" in game) return game;
  let claim: string | undefined;
  try {
    for (;;) {
      const turn = await takeTurn(game, guest, action);
      if (!("unjudged" in turn)) return turn;
      claim = turn.claim;
      if (claim) {
        // A judge can take seconds, so it reads outside the transaction. The next turn checks everything again.
        const refusal = await readRule(game, turn.unjudged, network);
        if (refusal) return refusal;
      } else {
        await sleep(POLL_MS); // This rule, or this guest's last one, is still being read.
      }
    }
  } finally {
    // Not before the try is saved, or this guest's next rule could be read for a try they no longer have.
    if (claim) await letGo(claim);
  }
}

/** Carries out one action, unless its rule needs a judgment first. */
function takeTurn(game: DailyGame, guest: string, action: PlayRequest): Promise<Turn> {
  return transaction(async (db) => {
    // A score and a surrender must never race past the same remaining try.
    await db.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [game.id, guest]);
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
      await db.query("insert into surrenders (game_id, guest_id) values ($1, $2)", [game.id, guest]);
      return { data: await loadProgress(db, game, guest) };
    }

    const { rule, submissionId } = action;
    const { problem } = checkRule(rule, bannedForms);
    if (problem) return { error: problem, status: 400 };

    // Claim the ID before a conflicting request can create a shared judgment.
    const submitted = await db.query(
      `insert into submissions (id, game_id, guest_id) values ($1, $2, $3)
       on conflict (id) do nothing returning id`,
      [submissionId, game.id, guest],
    );
    if (!submitted.rows.length) return { error: "That submission ID is already in use.", status: 409 };
    const judgment = await judgmentOrClaim(db, game, guest, rule);
    if (!("answer" in judgment)) {
      // Leave the ID available for another delivery if the judge can't score this one.
      await db.query("delete from submissions where id = $1", [submissionId]);
      return { unjudged: rule, claim: judgment.claim };
    }
    const result = scoreAnswer(cases, judgment.answer);
    if (result.status === "rejected") throw new Error("A saved judgment has no score");
    await db.query(
      `insert into scored_tries (submission_id, judgment_id, score, allowed_in_error, banned_in_error)
       values ($1, $2, $3, $4, $5)`,
      [submissionId, judgment.id, result.score, result.allowedInError, result.bannedInError],
    );
    return { data: await loadProgress(db, game, guest) };
  });
}
