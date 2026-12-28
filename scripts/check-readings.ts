// Checks finished human readings, naming IDs only: `npm run check:readings`.
import { readdirSync } from "node:fs";
import { checkReadings, readingsSchema, winningMismatches } from "../src/readings/readings.ts";
import { readJson } from "../src/server/load-puzzle.ts";
import { loadReadingInputs, READINGS_FOLDER } from "./readings-files.ts";

const { puzzle, ruleSet } = loadReadingInputs();
const files = readdirSync(READINGS_FOLDER).filter((name) => /^reader-\d+\.json$/.test(name));
if (files.length === 0) {
  console.log("No readings yet");
  process.exitCode = 1;
}

for (const name of files) {
  const readings = readingsSchema.parse(readJson(`${READINGS_FOLDER}/${name}`));
  const problems = checkReadings(puzzle, ruleSet, readings);
  console.log(`${readings.reader}, ${readings.stage} evidence: ${readings.verdicts.length} decisions, ${readings.verdicts.filter((v) => v.unsure).length} unsure`);
  if (problems.length > 0) {
    console.log(problems.map((problem) => `  ${problem}`).join("\n"));
    process.exitCode = 1;
    continue; // Compare with targets only once labeling is finished.
  }
  for (const { ruleIds, sameMeaning } of readings.pairs) {
    console.log(`  ${ruleIds.join(" and ")} ${sameMeaning ? "mean the same" : "differ in meaning"} to this reader`);
  }
  const mismatches = winningMismatches(puzzle, ruleSet, readings);
  console.log(`  Winning rule: ${10 - mismatches.length}/10 by this reading${mismatches.length ? `, differs on ${mismatches.join(", ")}` : ""}`);
}
