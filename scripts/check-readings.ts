// Checks finished human readings, naming IDs only: `npm run check:readings`.
import { readdirSync, readFileSync } from "node:fs";
import { puzzleSchema } from "../src/game/puzzle.ts";
import { checkReadings, readingsSchema, ruleSetSchema, winningMismatches } from "../src/readings/readings.ts";
import { PRIVATE_PUZZLE } from "../src/server/load-puzzle.ts";
import { READINGS_FOLDER, RULES_FILE } from "./readings-files.ts";

const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const puzzle = puzzleSchema.parse(read(PRIVATE_PUZZLE));
const ruleSet = ruleSetSchema.parse(read(RULES_FILE));
const files = readdirSync(READINGS_FOLDER).filter((name) => /^reader-\d+\.json$/.test(name));
if (files.length === 0) {
  console.log("No readings yet");
  process.exitCode = 1;
}

for (const name of files) {
  const readings = readingsSchema.parse(read(`${READINGS_FOLDER}/${name}`));
  const problems = checkReadings(puzzle, ruleSet, readings);
  console.log(`${readings.reader}, ${readings.stage} evidence: ${readings.verdicts.length} decisions, ${readings.verdicts.filter((v) => v.unsure).length} unsure`);
  if (problems.length > 0) {
    console.log(problems.map((problem) => `  ${problem}`).join("\n"));
    process.exitCode = 1;
    continue; // Compare with targets only once labeling is finished.
  }
  const mismatches = winningMismatches(puzzle, ruleSet, readings);
  console.log(`  Winning rule: ${10 - mismatches.length}/10 by this reading${mismatches.length ? `, differs on ${mismatches.join(", ")}` : ""}`);
}
