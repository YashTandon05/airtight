import { z } from "zod";
import type { Puzzle } from "../game/puzzle.ts";
import { checkRule } from "../game/rule.ts";
import { verdictSchema } from "../game/score.ts";

const nonBlank = z.string().trim().min(1);
const pairSchema = z.tuple([nonBlank, nonBlank]);

/** The rules a person reads. `covers` says why each was chosen and is never shown to a reader. */
export const ruleSetSchema = z.object({
  puzzleId: nonBlank,
  rules: z.array(z.object({ id: nonBlank, rule: nonBlank, covers: nonBlank })),
  /** Rules that may mean the same thing. Keep both in the same evaluation stage. */
  pairs: z.array(pairSchema),
});
export type RuleSet = z.infer<typeof ruleSetSchema>;

/** What the reader decides. Saved after every click, so it is often incomplete. */
export const decisionsSchema = z.object({
  verdicts: z.array(
    z.object({ ruleId: nonBlank, caseId: nonBlank, verdict: verdictSchema, unsure: z.boolean().optional(), note: z.string().optional() }),
  ),
  pairs: z.array(z.object({ ruleIds: pairSchema, sameMeaning: z.boolean() })),
});

/** One person's reference verdicts. A second reader gets a separate record. */
export const readingsSchema = decisionsSchema.extend({
  puzzleId: nonBlank,
  reader: nonBlank,
  stage: z.literal("development"),
  seenBefore: nonBlank,
});
export type Readings = z.infer<typeof readingsSchema>;

/** Lists everything that keeps the readings from being a complete set of 100 human decisions. */
export function checkReadings(puzzle: Puzzle, ruleSet: RuleSet, readings: Readings): string[] {
  if (ruleSet.puzzleId !== puzzle.id || readings.puzzleId !== puzzle.id) {
    return ["The puzzle, rules and readings don't belong together"];
  }
  const problems: string[] = [];

  const wordings = new Set(ruleSet.rules.map(({ rule }) => rule));
  const ruleIds = new Set(ruleSet.rules.map(({ id }) => id));
  const different = Math.min(wordings.size, ruleIds.size);
  if (different !== 10) problems.push(`Expected 10 different rules, found ${different}`);
  if (!wordings.has(puzzle.winning.rule)) problems.push("The winning rule is not among the rules");
  for (const { id, rule } of ruleSet.rules) {
    const { problem } = checkRule(rule, puzzle.bannedForms);
    if (problem) problems.push(`${id} breaks the puzzle limits: ${problem}`);
  }

  const caseIds = new Set(puzzle.cases.map(({ id }) => id));
  const read = new Set<string>();
  for (const { ruleId, caseId } of readings.verdicts) {
    const key = `${ruleId} ${caseId}`;
    if (!ruleIds.has(ruleId) || !caseIds.has(caseId)) problems.push(`Reading for unknown ${ruleId}, ${caseId}`);
    else if (read.has(key)) problems.push(`${ruleId} has more than one reading for ${caseId}`);
    read.add(key);
  }
  for (const ruleId of ruleIds) {
    const missing = [...caseIds].filter((caseId) => !read.has(`${ruleId} ${caseId}`));
    if (missing.length > 0) problems.push(`${ruleId} has no reading for ${missing.join(", ")}`);
  }
  for (const [a, b] of ruleSet.pairs) {
    if (!readings.pairs.some(({ ruleIds }) => ruleIds[0] === a && ruleIds[1] === b)) {
      problems.push(`No decision on whether ${a} and ${b} mean the same`);
    }
  }
  return problems;
}

/** Cases where the reader's verdict on the winning rule differs from the target. Use only after labeling. */
export function winningMismatches(puzzle: Puzzle, ruleSet: RuleSet, readings: Readings): string[] {
  const winning = ruleSet.rules.find(({ rule }) => rule === puzzle.winning.rule);
  return puzzle.cases
    .filter(({ id, target }) => readings.verdicts.find((v) => v.ruleId === winning?.id && v.caseId === id)?.verdict !== target)
    .map(({ id }) => id);
}
