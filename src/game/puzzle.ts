import { z } from "zod";
import { scoreAnswer, verdictSchema } from "./score.ts";

const text = z.string().trim().min(1);
const caseSchema = z.object({ id: text, situation: text, target: verdictSchema });
/** A rule with a fixed judgment, kept raw so that scoring always validates it. */
const scoredRuleSchema = z.object({ rule: text, answer: z.unknown() });

export const puzzleSchema = z.object({
  id: text,
  title: text,
  setting: text,
  goal: text,
  bannedForms: z.array(text).min(1),
  cases: z.array(caseSchema),
  winning: scoredRuleSchema,
  examples: z.array(scoredRuleSchema.extend({ id: text })).min(1),
});
export type Puzzle = z.infer<typeof puzzleSchema>;

/** Lists everything that stops a puzzle from being played. */
export function checkPuzzle({ cases, winning, examples }: Puzzle): string[] {
  const problems: string[] = [];

  const allowed = cases.filter(({ target }) => target === "allowed").length;
  const banned = cases.length - allowed;
  if (allowed !== 5 || banned !== 5) {
    problems.push(`Expected 5 allowed and 5 banned targets, found ${allowed} and ${banned}`);
  }
  if (hasRepeats(cases)) problems.push("Repeated case ID");
  if (hasRepeats(examples)) problems.push("Repeated example ID");

  const win = scoreAnswer(cases, winning.answer);
  if (win.status === "rejected") problems.push(`The winning rule has no score: ${win.problem}`);
  else if (win.score !== 10) problems.push(`The winning rule scores ${win.score}`);

  for (const { id, answer } of examples) {
    const result = scoreAnswer(cases, answer);
    if (result.status === "rejected") problems.push(`Example ${id} has no score: ${result.problem}`);
    else if (result.score === 10) problems.push(`Example ${id} gives away a perfect rule`);
  }
  return problems;
}

function hasRepeats(items: { id: string }[]) {
  return new Set(items.map(({ id }) => id)).size !== items.length;
}
