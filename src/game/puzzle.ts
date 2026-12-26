import { z } from "zod";
import { checkRule } from "./rule.ts";
import { scoreAnswer, verdictSchema } from "./score.ts";

const nonBlank = z.string().trim().min(1);
const caseSchema = z.object({ id: nonBlank, situation: nonBlank, target: verdictSchema });
/** A rule with a fixed judgment, kept raw so that scoring always validates it. */
const judgedRuleSchema = z.object({ rule: nonBlank, judgment: z.unknown() });

export const puzzleSchema = z.object({
  id: nonBlank,
  title: nonBlank,
  setting: nonBlank,
  goal: nonBlank,
  bannedForms: z.array(nonBlank).min(1),
  cases: z.array(caseSchema),
  winning: judgedRuleSchema,
  examples: z.array(judgedRuleSchema.extend({ id: nonBlank })).min(1),
});
export type Puzzle = z.infer<typeof puzzleSchema>;

/** Lists everything that stops a puzzle from being played. */
export function checkPuzzle({ cases, winning, examples, bannedForms }: Puzzle): string[] {
  const problems: string[] = [];

  const allowed = cases.filter(({ target }) => target === "allowed").length;
  const banned = cases.length - allowed;
  if (allowed !== 5 || banned !== 5) {
    problems.push(`Expected 5 allowed and 5 banned targets, found ${allowed} and ${banned}`);
  }
  if (hasRepeats(cases)) problems.push("Repeated case ID");
  if (hasRepeats(examples)) problems.push("Repeated example ID");

  const { problem } = checkRule(winning.rule, bannedForms);
  if (problem) problems.push(`Winning rule: ${problem}`);
  const win = scoreAnswer(cases, winning.judgment);
  if (win.status === "rejected") problems.push(`The winning rule has no score: ${win.problem}`);
  else if (win.score !== 10) problems.push(`The winning rule scores ${win.score}`);

  for (const { id, rule, judgment } of examples) {
    const { problem } = checkRule(rule, bannedForms);
    if (problem) problems.push(`Example ${id}: ${problem}`);
    const result = scoreAnswer(cases, judgment);
    if (result.status === "rejected") problems.push(`Example ${id} has no score: ${result.problem}`);
    else if (result.score === 10) problems.push(`Example ${id} gives away a perfect rule`);
  }
  return problems;
}

function hasRepeats(items: { id: string }[]) {
  return new Set(items.map(({ id }) => id)).size !== items.length;
}
