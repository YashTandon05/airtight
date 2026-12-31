import { existsSync } from "node:fs";
import { join } from "node:path";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import seals from "../puzzles/seals.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import { PRIVATE_FOLDER } from "../src/server/load-puzzle.ts";

/** Five public puzzles to rotate, in order of ID. Each is about another object, so no two have the same text in any field. */
export const standIns = ["basket", "helmet", "kite", "lantern", "umbrella"].map((object) => {
  const puzzle = puzzleSchema.parse(JSON.parse(JSON.stringify(practice).replaceAll("umbrella", object)));
  return { ...puzzle, bannedForms: [...puzzle.bannedForms, `${object}ful`] };
});

/** The files of the daily puzzles, on a machine that has them. A test that reads one compares labels, so a failure can't print its text. */
export const privatePuzzleFiles = Object.keys(seals).map((name) => join(PRIVATE_FOLDER, "puzzles", `${name}.json`)).filter((file) => existsSync(file));
