import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";

/** Five public puzzles to rotate, in order of ID. Each is about another object, so no two share a setting, case, rule or reason. */
export const standIns = ["basket", "helmet", "kite", "lantern", "umbrella"].map((object) =>
  puzzleSchema.parse(JSON.parse(JSON.stringify(practice).replaceAll("umbrella", object))));
