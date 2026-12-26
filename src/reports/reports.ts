import type { Progress } from "../game/progress.ts";
import type { Verdict } from "../game/score.ts";
import type { Refusal } from "../server/daily.ts";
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
  db: Connection, { history, finish }: Progress, tries: { submissionId: string }[], { disagree, situation }: Disagreement,
): Promise<{ data: { reported: true } } | Refusal> {
  const entry = history[disagree - 1];
  const shown = finish?.bestIndex === disagree - 1 ? finish.cases : [entry?.allowedInError, entry?.bannedInError];
  if (!shown.some((verdict) => verdict?.situation === situation)) {
    return { error: "You can only report a verdict you've seen on one of your tries.", status: 409 };
  }
  await db.query(
    `with newly_reported as (
       update scored_tries set reported = array_append(reported, $2)
        where submission_id = $1 and $2 <> all(reported) returning judgment_id
     )
     insert into reports (day, puzzle_id, judge_version, setting, rule, case_id, situation, verdict, reason)
     select g.day, p.id, j.judge_version, p.pack->>'setting', j.rule,
            sealed->>'id', sealed->>'situation', given->>'verdict', given->>'reason'
       from newly_reported t
       join judgments j on j.id = t.judgment_id
       join daily_games g on g.id = j.game_id
       join puzzles p on p.id = g.puzzle_id
       cross join jsonb_array_elements(p.pack->'cases') as cases (sealed)
       join jsonb_array_elements(j.answer->'verdicts') as verdicts (given) on given->>'caseId' = sealed->>'id'
      where sealed->>'situation' = $2
         on conflict do nothing`,
    [tries[disagree - 1].submissionId, situation],
  );
  return { data: { reported: true } };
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

/** Records how a reviewer read the rule, replacing any earlier answer. Says whether the report exists. */
export function reviewReport(id: string, reference: Verdict) {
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
