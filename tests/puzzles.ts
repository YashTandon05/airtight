import { existsSync } from "node:fs";
import { join } from "node:path";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import seals from "../puzzles/seals.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import { PRIVATE_PUZZLES } from "../src/server/load-puzzle.ts";

/** Five public puzzles to rotate, in order of ID. Each is about another object, so no two share a setting, goal, case or rule. */
export const standIns = ["basket", "helmet", "kite", "lantern", "umbrella"].map((object) => {
  const puzzle = puzzleSchema.parse(JSON.parse(JSON.stringify(practice).replaceAll("umbrella", object)));
  return { ...puzzle, id: `${object}-stand-in`, bannedForms: [...puzzle.bannedForms, `${object}ful`] };
});

/** The sealed private puzzles, on a machine that has them. A test that reads one compares labels, so a failure can't print its text. */
export const privatePuzzleFiles = Object.keys(seals).map((name) => join(PRIVATE_PUZZLES, `${name}.json`)).filter((file) => existsSync(file));

/** A name for the puzzle at this index that a failure may print. */
export const letter = (index: number) => String.fromCharCode(97 + index);
