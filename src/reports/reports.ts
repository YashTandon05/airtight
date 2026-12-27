import { hasSeen, type Progress } from "../game/progress.ts";
import type { Verdict } from "../game/score.ts";
import { gameEnded, type Refusal } from "../server/daily.ts";
import { transaction, type Connection } from "../server/postgres.ts";

/** Which verdict a player disagrees with. The rule, verdict and reason come from the judgment saved for that try. */
export type Disagreement = { disagree: number; situation: string };
/** What a reviewer sees before answering. It leaves out the judge's verdict, so that can't sway them. */
export type WaitingReport = { id: string; setting: string; rule: string; situation: string };
/** `reference` is how the reviewer read the rule. It's a judge error if the judge read it differently. */
export type ReviewedReport = WaitingReport & {
  puzzleId: string; caseId: string; judgeVersion: string;
  verdict: Verdict; reason: string; reference: Verdict; judgeError: boolean;
};

/** Copies one verdict into the reports, if this player has seen it. */
export async function saveReport(
  db: Connection, progress: Progress, tries: { submissionId: string; reported: string[] }[],
  { disagree: number, situation }: Disagreement,
): Promise<{ data: { reported: true } } | Refusal> {
  if (!hasSeen(progress, number, situation)) {
    return { error: "You can only report a verdict you've seen on one of your tries.", status: 409 };
  }
  const { submissionId, reported } = tries[number - 1];
  if (reported.includes(situation)) return { data: { reported: true } }; // A reviewer may have deleted it since.
  const { rows } = await db.query(
    `with reported_try as (
       update scored_tries set reported = array_append(reported, $2) where submission_id = $1 returning judgment_id
     ), report as (
       insert into reports (day, puzzle_id, judge_version, setting, rule, case_id, situation, verdict, reason)
       select g.day, p.id, j.judge_version, p.pack->>'setting', j.rule,
              sealed->>'id', sealed->>'situation', given->>'verdict', given->>'reason'
         from reported_try t
         join judgments j on j.id = t.judgment_id
         join daily_games g on g.id = j.game_id
         join puzzles p on p.id = g.puzzle_id
         cross join jsonb_array_elements(p.pack->'cases') as cases (sealed)
         join jsonb_array_elements(j.answer->'verdicts') as verdicts (given) on given->>'caseId' = sealed->>'id'
        where sealed->>'situation' = $2
           on conflict do nothing
     )
     select 1 from reported_try`,
    [submissionId, situation],
  );
  // The daily cleanup can delete the try while this waits for it.
  return rows.length ? { data: { reported: true } } : gameEnded;
}

export function waitingReports() {
  return transaction(async (db) => {
    const { rows } = await db.query<WaitingReport>(
      "select id, setting, rule, situation from reports where reference is null order by day, id",
    );
    return rows;
  });
}

/** The only reports that later evaluation may use. */
export function reviewedReports() {
  return transaction(async (db) => {
    const { rows } = await db.query<ReviewedReport>(
      `select id, setting, rule, situation, puzzle_id as "puzzleId", case_id as "caseId", judge_version as "judgeVersion",
              verdict, reason, reference, verdict <> reference as "judgeError"
         from reports where reference is not null order by day, id`,
    );
    return rows;
  });
}

/** Records how a reviewer read the rule, or null if they no longer want to say. Says whether the report exists. */
export function reviewReport(id: string, reference: Verdict | null) {
  return transaction(async (db) => {
    const { rows } = await db.query("update reports set reference = $2 where id::text = $1 returning id", [id, reference]);
    return rows.length > 0;
  });
}

/** Deletes a report for good. Says whether it existed. */
export function deleteReport(id: string) {
  return transaction(async (db) => {
    const { rows } = await db.query("delete from reports where id::text = $1 returning id", [id]);
    return rows.length > 0;
  });
}
