// Checks the private puzzle without printing it: `npm run check:private`.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { checkPuzzle, puzzleSchema } from "../src/game/puzzle.ts";
import seals from "../puzzles/seals.json" with { type: "json" };

const raw = JSON.parse(readFileSync("private/puzzles/office-fridge.json", "utf8"));
const puzzle = puzzleSchema.parse(raw);
const problems = checkPuzzle(puzzle);

const sealed = JSON.stringify([raw.salt, ...puzzle.cases.map(({ id, situation, target }) => [id, situation, target])]);
if (createHash("sha256").update(sealed).digest("hex") !== seals["office-fridge"]) {
  problems.push("The cases have changed since they were sealed");
}

const secrets = [puzzle.winning.rule, ...puzzle.cases.map(({ situation }) => situation)];
const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" });
for (const file of tracked.split("\0").filter(Boolean)) {
  const text = readFileSync(file, "utf8");
  if (secrets.some((secret) => text.includes(secret))) problems.push(`${file} contains private puzzle text`);
}

console.log(problems.length > 0 ? problems.join("\n") : "Sealed cases unchanged. The winning rule scores 10. No private text in public files.");
process.exitCode = problems.length > 0 ? 1 : 0;
