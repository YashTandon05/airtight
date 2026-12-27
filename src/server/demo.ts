import { z } from "zod";
import type { Puzzle } from "../game/puzzle.ts";
import { scoreAnswer, type ScoreFeedback } from "../game/score.ts";
import { currentGame, gameEnded, type Refusal } from "./daily.ts";
import { isOutOfBudget } from "./judge.ts";
import { transaction } from "./postgres.ts";

export const demoRequest = z.union([
  z.object({ gameId: z.uuidv4(), exampleId: z.string() }),
  z.object({ gameId: z.uuidv4(), perfect: z.literal(true) }),
]);
export type DemoRequest = z.infer<typeof demoRequest>;
/** The page already lists every other example's rule, so only the perfect one comes with its wording. */
export type DemoScore = ScoreFeedback & { rule?: string };

/** Scores one example's fixed judgment. It never learns which guest is asking, creates no try and calls no provider. */
export async function replayExample(choice: DemoRequest): Promise<{ data: DemoScore } | Refusal> {
  const game = await currentGame(choice.gameId);
  if ("error" in game) return game;
  const { cases, examples, winning } = game.pack;
  if ("perfect" in choice) {
    // It gives the puzzle away, so it waits until no new rule can be read.
    if (!await isOutOfBudget(game)) {
      return { error: "Today's puzzle is open again. Refresh to play it.", status: 409 };
    }
    // Saved before the rule goes out, because someone may have had it read already. Playing it back must not score.
    await transaction((db) => db.query("update daily_games set perfect_example_shown = true where id = $1", [game.id]));
    if (Date.now() >= game.resetAt) return gameEnded;
    return { data: { rule: winning.rule, ...replay(cases, winning.judgment) } };
  }
  const example = examples.find(({ id }) => id === choice.exampleId);
  if (!example) return { error: "That example isn't in this puzzle.", status: 404 };
  return { data: replay(cases, example.judgment) };
}

function replay(cases: Puzzle["cases"], judgment: unknown): ScoreFeedback {
  const result = scoreAnswer(cases, judgment);
  if (result.status === "rejected") throw new Error(`An example has no score: ${result.problem}`);
  const { score, allowedInError, bannedInError } = result;
  return { score, allowedInError, bannedInError };
}

/** Everything the browser may know before an example is chosen. */
export function demoView({ title, setting, goal, bannedForms, examples }: Puzzle) {
  return { title, setting, goal, bannedForms, examples: examples.map(({ id, rule }) => ({ id, rule })) };
}
