import { z } from "zod";

export const verdictSchema = z.enum(["allowed", "banned"]);
export type Verdict = z.infer<typeof verdictSchema>;

export type SealedCase = { id: string; situation: string; target: Verdict };

export const answerSchema = z.object({
  verdicts: z.array(z.object({ caseId: z.string(), verdict: verdictSchema, reason: z.string().trim().min(1) })),
});
type CaseVerdict = z.infer<typeof answerSchema>["verdicts"][number];

export type Miss = { situation: string; reason: string };

export type ScoreFeedback = {
  score: number;
  /** The first sealed case the rule let through by mistake. */
  allowedInError?: Miss | null;
  /** The first sealed case the rule blocked by mistake. */
  bannedInError?: Miss | null;
};

export type Scored = ScoreFeedback & { status: "scored" };

export type Rejected = { status: "rejected"; problem: string };

/**
 * Scores a judge's raw answer against the targets. Anything short of exactly
 * one valid verdict per case is rejected, so it can never become a score.
 */
export function scoreAnswer(cases: SealedCase[], answer: unknown): Scored | Rejected {
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success) return rejected(z.prettifyError(parsed.error));

  const caseIds = new Set(cases.map(({ id }) => id));
  const byCase = new Map<string, CaseVerdict>();
  for (const verdict of parsed.data.verdicts) {
    if (!caseIds.has(verdict.caseId)) return rejected(`Verdict for unknown case ${verdict.caseId}`);
    if (byCase.has(verdict.caseId)) return rejected(`Repeated verdict for case ${verdict.caseId}`);
    byCase.set(verdict.caseId, verdict);
  }

  const result: Scored = { status: "scored", score: 0 };
  for (const { id, situation, target } of cases) {
    const found = byCase.get(id);
    if (!found) return rejected(`No verdict for case ${id}`);
    const { verdict, reason } = found;
    if (verdict === target) result.score += 1;
    else if (verdict === "allowed") result.allowedInError ??= { situation, reason };
    else result.bannedInError ??= { situation, reason };
  }
  return result;
}

function rejected(problem: string): Rejected {
  return { status: "rejected", problem };
}
