import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { bestScore, type Progress, type ScoredTry } from "../game/progress.ts";
import { checkSubmissionRule } from "../game/rule.ts";
import { answerSchema, scoreAnswer } from "../game/score.ts";
import { shareChoice } from "../game/share.ts";
import { saveReport } from "../reports/reports.ts";
import { clearExpiredGames } from "./cleanup.ts";
import {
  currentGame, DailyReset, gameEnded, openToday, playedBefore, requireActiveGame, savedGame, type DailyGame, type Refusal,
} from "./daily.ts";
import { demoView } from "./demo.ts";
import { isOutOfBudget, judgmentOrClaim, letGo, newGameVersion, readRule, unscored, usesOpenAI, type Unjudged } from "./judge.ts";
import { noteArrival, noteRefusal, noteRetry } from "./notes.ts";
import { transaction, type Connection } from "./postgres.ts";
import { CALL_ENDS_WITHIN_MS } from "./spending.ts";

export const playRequest = z.union([
  // Phone keyboards leave a space after the last word. It isn't part of the wording that friends share a judgment for.
  z.strictObject({ gameId: z.uuidv4(), submissionId: z.uuidv4().toLowerCase(), rule: z.string().trim() }),
  z.strictObject({ gameId: z.uuidv4(), confirmGiveUp: z.literal(true) }),
  z.strictObject({ gameId: z.uuidv4(), revealExample: z.literal(true) }),
  z.strictObject({ gameId: z.uuidv4(), share: shareChoice }),
  z.strictObject({ gameId: z.uuidv4(), viewResult: z.uuidv4() }),
  z.strictObject({ gameId: z.uuidv4(), disagree: z.int().min(1).max(3), situation: z.string() }),
]);
export type PlayRequest = z.infer<typeof playRequest>;

type SavedTry = Required<ScoredTry> & { submissionId: string; surrendered: boolean; answer: unknown };

async function savedTries(db: Connection, game: DailyGame, guest?: string, forReport = false): Promise<SavedTry[]> {
  if (!guest) return [];
  const { rows } = await db.query<SavedTry>(
    `select s.id as "submissionId", j.rule, j.answer, t.score, t.reported,
            t.allowed_in_error as "allowedInError", t.banned_in_error as "bannedInError",
            g.guest_id is not null as surrendered
       from submissions s join scored_tries t on t.submission_id = s.id
       join judgments j on j.id = t.judgment_id
       left join surrenders g on g.game_id = s.game_id and g.guest_id = s.guest_id
      where s.game_id = $1 and s.guest_id = $2 and not ($3 and t.score_only) order by t.id`,
    [game.id, guest, forReport],
  );
  return rows;
}

function progress(game: DailyGame, rows: SavedTry[]): Progress {
  const history = rows.map(({ rule, score, allowedInError, bannedInError, reported }) => ({
    rule, score, allowedInError, bannedInError, reported: reported.length ? reported : undefined,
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
  for (;;) {
    const { game, progress, reading } = await transaction(async (db) => {
      await clearExpiredGames(db);
      const game = await openToday(db, newGameVersion());
      // The guest lock covers the interval before a new claim commits. If a claim just disappeared,
      // its score is already visible to the next query.
      const pending = guest && await db.query(
        `select 1 where not pg_try_advisory_xact_lock(hashtext($1::uuid::text), hashtext($2::uuid::text))
         union all
         select 1 from pending_readings where game_id = $1 and guest_id = $2 and expires_at > $3
         union all
         select 1 from submissions where game_id = $1 and guest_id = $2 and waiting_until > $3`,
        [game.id, guest, new Date()],
      );
      return { game, progress: await loadProgress(db, game, guest), reading: !!pending && pending.rows.length > 0 };
    });
    const outOfBudget = await isOutOfBudget(game);
    // Count down from the server's clock. If the page itself crossed midnight, open the new game.
    const resetInMs = game.resetAt - Date.now();
    if (resetInMs > 0) {
      return {
        gameId: game.id, day: game.day, puzzleId: game.pack.id, resetInMs, ...demoView(game.pack), progress, outOfBudget, reading,
        live: usesOpenAI(game),
      };
    }
  }
}

const POLL_MS = 250;
export type SharedResult = { scores: number[]; includesRule: boolean; rule?: string };
type Done = { data: Progress | { rule: string } | { resultId: string } | SharedResult | { reported: true } };
type Reply = Done | Refusal;
/** Only the request that inserted the try may deliver its score after midnight. */
type Scored = { data: Progress | { lateScore: number }; scored: number };
/** A rule without a judgment. It comes with a claim if this request is the one that should have it read. */
type NeedsReading = Unjudged & { unjudged: string };

/** `lastPlayed` is the date of the last score in this browser, if it still remembers one. */
type Visitor = { guest: string; network: string; lastPlayed?: string };

export async function playGame(visitor: Visitor, action: PlayRequest): Promise<((Done | Scored) & { day: string }) | Refusal> {
  // Accepting a request settles its date. A reading that ends after midnight still belongs to this game.
  // A report changes no game and returns nothing about one, so yesterday's page can still send it.
  const game = await ("disagree" in action ? savedGame : currentGame)(action.gameId);
  if ("error" in game) return game;
  const { day } = game;
  const reply = await completeAction(game, visitor, action);
  if ("submissionId" in action) {
    if ("error" in reply && reply.reason) await noteRefusal(action.submissionId, reply.reason);
    if ("data" in reply && !("scored" in reply)) await noteRetry(action.submissionId);
  }
  if ("viewResult" in action && "data" in reply) await noteArrival(game.id, visitor.guest);
  if ("scored" in reply && "lateScore" in reply.data) return { ...reply, day };
  // The commit itself can hold a reply past midnight, and so can a note.
  if (!("disagree" in action) && Date.now() >= game.resetAt) {
    if ("scored" in reply && "submissionId" in action) {
      return { ...await transaction((db) => scoreOnly(db, action.submissionId, reply.scored)), day };
    }
    return gameEnded;
  }
  return "error" in reply ? reply : { ...reply, day };
}

async function completeAction(game: DailyGame, visitor: Visitor, action: PlayRequest): Promise<Reply | Scored> {
  let claim: string | undefined;
  let sharedClaimExpiresAt = 0;
  let waiting = false;
  const waitDeadline = Date.now() + CALL_ENDS_WITHIN_MS;
  try {
    for (;;) {
      const outcome = await carryOut(game, visitor, action, claim);
      if ("scored" in outcome) {
        claim = undefined;
        waiting = false;
      }
      if (!("unjudged" in outcome)) return outcome;
      claim = outcome.claim;
      if (!claim) waiting = true;
      if (Date.now() >= waitDeadline) return unscored;
      if (claim) {
        // An accepted submission may wait past reset for a shared reading, but cannot start one then.
        if (Date.now() >= game.resetAt) return gameEnded;
        // The shared reading ended without a judgment. Only take over an expired claim (a crash).
        if (Date.now() < sharedClaimExpiresAt) return unscored;
        // A judge can take seconds, so it reads outside the transaction. Then carryOut checks the tries again.
        const refusal = await readRule(game, outcome.unjudged, visitor.network);
        if (refusal) return refusal;
      } else {
        sharedClaimExpiresAt = outcome.sharedClaimExpiresAt ?? sharedClaimExpiresAt;
        await sleep(POLL_MS); // This rule, or this guest's last one, is still being read.
      }
    }
  } catch (error) {
    if (error instanceof DailyReset) return gameEnded;
    throw error;
  } finally {
    // A failed reading or a surrender during judging leaves no try to release the claim.
    const abandoned = claim;
    if (abandoned) await transaction((db) => letGo(db, abandoned));
    if (waiting && "submissionId" in action) {
      await transaction((db) => stopWaiting(db, action.submissionId));
    }
  }
}

function stopWaiting(db: Connection, submissionId: string) {
  return db.query("update submissions set waiting_until = null where id = $1", [submissionId]);
}

/** A late finish never showed the player the cases, so it cannot unlock reports about them. */
async function scoreOnly(db: Connection, submissionId: string, score: number) {
  await db.query("update scored_tries set score_only = true where submission_id = $1", [submissionId]);
  return { data: { lateScore: score }, scored: score };
}

/** Carries out one action, unless its rule needs a judgment first. */
function carryOut(
  game: DailyGame, { guest, lastPlayed }: Visitor, action: PlayRequest, claim?: string,
): Promise<Reply | Scored | NeedsReading> {
  return transaction(async (db) => {
    // Serialize reports with each other. They can read earlier tries while a new score waits to commit.
    const lock = "disagree" in action ? `reports:${guest}` : guest;
    await db.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [game.id, lock]);
    if (!("submissionId" in action || "disagree" in action)) requireActiveGame(game.resetAt);
    const tries = await savedTries(db, game, guest, "disagree" in action);
    const current = progress(game, tries);
    if ("share" in action) {
      if (!current.finish) return { error: "Finish before sharing your result.", status: 409 };
      const included = action.share === "scores" ? null : action.share;
      if (included !== null && tries[included - 1]?.score !== bestScore(tries)) {
        return { error: "Choose a rule that earned your best score.", status: 400 };
      }
      const choice = [game.id, guest, included];
      const { rows: [existing] } = await db.query<{ resultId: string }>(
        `select id as "resultId" from shared_results
          where game_id = $1 and guest_id = $2 and included_try is not distinct from $3`, choice,
      );
      if (existing) return { data: existing };
      const { rows } = await db.query<{ resultId: string }>(
        `insert into shared_results (game_id, guest_id, included_try)
         values ($1, $2, $3) returning id as "resultId"`,
        choice,
      );
      requireActiveGame(game.resetAt);
      return { data: rows[0] };
    }
    if ("viewResult" in action) {
      const { rows: [link] } = await db.query<{ guest_id: string; included_try: number | null }>(
        "select guest_id, included_try from shared_results where id = $1 and game_id = $2", [action.viewResult, game.id],
      );
      if (!link) return { error: "This result is unavailable. Links expire at midnight Pacific time.", status: 404 };
      const sender = await savedTries(db, game, link.guest_id);
      const scores = sender.map((entry) => entry.score);
      const rule = current.finish && link.included_try ? sender[link.included_try - 1].rule : undefined;
      return { data: { scores, includesRule: link.included_try !== null, rule } };
    }
    if ("disagree" in action) return saveReport(db, current, tries, action);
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
      requireActiveGame(game.resetAt);
      return { data: progress(game, tries.map((entry) => ({ ...entry, surrendered: true }))) };
    }

    const { rule, submissionId } = action;
    const { problem } = checkSubmissionRule(rule, bannedForms);
    if (problem) return { error: problem, status: 400 };
    if (game.perfectExampleShown && rule === winning.rule) {
      return { error: "The demo has shown this 10/10 rule, so it can't score today. No try used.", status: 409 };
    }

    // The ID stays with this guest if the judge fails, so they can retry it and nobody else can use it.
    const owner = [submissionId, game.id, guest];
    await db.query("insert into submissions (id, game_id, guest_id) values ($1, $2, $3) on conflict (id) do nothing", owner);
    const { rows: [own] } = await db.query<{ waiting_until: Date | null; refused: boolean }>(
      "select waiting_until, refusals <> '{}' as refused from submissions where id = $1 and game_id = $2 and guest_id = $3", owner,
    );
    if (!own) return { error: "That submission ID is already in use.", status: 409 };
    const judgment = await judgmentOrClaim(db, game, guest, rule);
    if (!("answer" in judgment)) {
      if (!judgment.claim && (!own.waiting_until || own.waiting_until.getTime() <= Date.now())) {
        await db.query("update submissions set waiting_until = $2 where id = $1", [submissionId, new Date(Date.now() + CALL_ENDS_WITHIN_MS)]);
      }
      return { unjudged: rule, ...judgment };
    }
    const result = scoreAnswer(cases, judgment.answer);
    if (result.status === "rejected") throw new Error("A saved judgment has no score");
    const kind = own.refused ? "retried" : claim ? "fresh" : own.waiting_until ? "waited" : "reused";
    await db.query(
      `insert into scored_tries (submission_id, judgment_id, score, allowed_in_error, banned_in_error, feedback_kind, played_before)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        submissionId, judgment.id, result.score, result.allowedInError, result.bannedInError, kind,
        await playedBefore(db, game, lastPlayed),
      ],
    );
    // Until both the reader and any waiting guest can receive a score, reports must not see a finish.
    if (claim) await letGo(db, claim);
    if (own.waiting_until) await stopWaiting(db, submissionId);
    const data = await loadProgress(db, game, guest);
    if (Date.now() >= game.resetAt) return scoreOnly(db, submissionId, result.score);
    return { data, scored: result.score };
  });
}
