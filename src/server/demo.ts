import { scoreAnswer, type Miss } from "../game/score.ts";
import { loadPuzzle } from "./load-puzzle.ts";

export type DemoResult = { score: number; allowedInError?: Miss; bannedInError?: Miss };

/**
 * Scores one example's fixed judgment. Creates no try and calls no provider.
 * Returns undefined when the puzzle has no such example.
 */
export function replayExample(exampleId: string): DemoResult | undefined {
  const { cases, examples } = loadPuzzle();
  const example = examples.find(({ id }) => id === exampleId);
  if (!example) return undefined;
  const result = scoreAnswer(cases, example.answer);
  if (result.status === "rejected") throw new Error(`Example ${exampleId} has no score: ${result.problem}`);
  const { score, allowedInError, bannedInError } = result;
  return { score, allowedInError, bannedInError };
}

/** Everything the browser may know before an example is chosen. */
export function showDemo() {
  const { title, setting, goal, bannedForms, examples } = loadPuzzle();
  return { title, setting, goal, bannedForms, examples: examples.map(({ id, rule }) => ({ id, rule })) };
}
