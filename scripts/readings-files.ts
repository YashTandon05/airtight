import { readFileSync } from "node:fs";
import { puzzleSchema } from "../src/game/puzzle.ts";
import { ruleSetSchema } from "../src/readings/readings.ts";
import { PRIVATE_FOLDER, PRIVATE_PUZZLE } from "../src/server/load-puzzle.ts";

export const READINGS_FOLDER = `${PRIVATE_FOLDER}/readings/office-fridge`;

export function loadReadingInputs() {
  return {
    puzzle: puzzleSchema.parse(readJson(PRIVATE_PUZZLE)),
    ruleSet: ruleSetSchema.parse(readJson(`${READINGS_FOLDER}/rules.json`)),
  };
}

export function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}
