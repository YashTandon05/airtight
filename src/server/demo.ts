import type { Puzzle } from "../game/puzzle.ts";
import { scoreAnswer, type Scored } from "../game/score.ts";
import { openToday } from "./daily.ts";
import { transaction } from "./postgres.ts";

export type DemoResult = Omit<Scored, "status">;

/**
 * Scores one example's fixed judgment. Creates no try and calls no provider.
 * Returns undefined when the puzzle has no such example.
 */
export async function replayExample(exampleId: string): Promise<DemoResult | undefined> {
  const { pack: { cases, examples } } = await transaction(openToday);
  const example = examples.find(({ id }) => id === exampleId);
  if (!example) return undefined;
  const result = scoreAnswer(cases, example.judgment);
  if (result.status === "rejected") throw new Error(`Example ${exampleId} has no score: ${result.problem}`);
  const { score, allowedInError, bannedInError } = result;
  return { score, allowedInError, bannedInError };
}

/** Everything the browser may know before an example is chosen. */
export function demoView({ title, setting, goal, bannedForms, examples }: Puzzle) {
  return { title, setting, goal, bannedForms, examples: examples.map(({ id, rule }) => ({ id, rule })) };
}
