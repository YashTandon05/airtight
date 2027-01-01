import type { Puzzle } from "../src/game/puzzle.ts";
import type { Verdict } from "../src/game/score.ts";
import { evaluate } from "../src/readings/evaluate.ts";
import { openAIJudge } from "../src/server/openai.ts";
import { MODEL } from "./pilot.ts";

/** Has the live judge read one rule for each puzzle, all at once. A line names only the puzzle, its score and the misread cases. */
export function checkPuzzles(checks: { puzzle: Puzzle; rule: string }[], { key, transport }: { key: string; transport?: typeof fetch }) {
  const judge = openAIJudge(MODEL, key, transport);
  return Promise.all(checks.map(async ({ puzzle, rule }) => {
    const { readings: [reading], stopped } = await evaluate(judge, puzzle, [{ id: "rule", rule }], 1);
    const result = { puzzle: puzzle.id, rule, reading, charged: reading?.charged ?? 0 };
    if (reading?.status !== "scored") {
      return { ...result, score: undefined, line: `${puzzle.id}: no complete reading${stopped ? ` (${stopped.reason})` : ""}` };
    }
    const inError = (verdict: Verdict) => {
      const ids = puzzle.cases.filter(({ id, target }) => reading.verdicts[id] === verdict && target !== verdict).map(({ id }) => id);
      return ids.length ? [`${verdict} in error: ${ids.join(", ")}`] : [];
    };
    const { score } = reading;
    return { ...result, score, line: [`${puzzle.id}: ${score}/10`, ...inError("allowed"), ...inError("banned")].join("; ") };
  }));
}
