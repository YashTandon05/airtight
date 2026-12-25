// Checks the private puzzle without printing it: `npm run check:private`.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import seals from "../puzzles/seals.json" with { type: "json" };
import { checkPuzzle, puzzleSchema } from "../src/game/puzzle.ts";
import { PRIVATE_PUZZLE } from "../src/server/load-puzzle.ts";
import { findSecrets } from "./puzzle-secrets.ts";

const raw = JSON.parse(readFileSync(PRIVATE_PUZZLE, "utf8"));
const puzzle = puzzleSchema.parse(raw);
const problems = checkPuzzle(puzzle);

const sealed = JSON.stringify([raw.salt, ...puzzle.cases.map(({ id, situation, target }) => [id, situation, target])]);
if (createHash("sha256").update(sealed).digest("hex") !== seals["office-fridge"]) {
  problems.push("The cases have changed since they were sealed");
}

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 2 ** 30 });
for (const file of git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean)) {
  problems.push(...findSecrets(puzzle, readFileSync(file, "utf8")).map((secret) => `${file} contains ${secret}`));
}
problems.push(...findSecrets(puzzle, git("log", "--all", "--patch", "--format=%B")).map((secret) => `Git history contains ${secret}`));

console.log(problems.join("\n") || "Sealed cases unchanged. The winning rule scores 10. No private text in public files or Git history.");
process.exitCode = problems.length > 0 ? 1 : 0;
