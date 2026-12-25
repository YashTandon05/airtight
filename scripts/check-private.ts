// Checks private puzzles and readings without printing them: `npm run check:private`.
// The pre-push hook runs it, because CI never has the private files.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import seals from "../puzzles/seals.json" with { type: "json" };
import { checkPuzzle, puzzleSchema } from "../src/game/puzzle.ts";
import { PRIVATE_FOLDER, PRIVATE_PUZZLE } from "../src/server/load-puzzle.ts";
import { findLabeled, findSecrets } from "./puzzle-secrets.ts";

if (!existsSync(PRIVATE_PUZZLE)) {
  console.log("No private puzzle on this machine, so there is nothing to check.");
  process.exit();
}

const raw = JSON.parse(readFileSync(PRIVATE_PUZZLE, "utf8"));
const puzzle = puzzleSchema.parse(raw);
const problems = checkPuzzle(puzzle);

const sealed = JSON.stringify([raw.salt, ...puzzle.cases.map(({ id, situation, target }) => [id, situation, target])]);
if (createHash("sha256").update(sealed).digest("hex") !== seals["office-fridge"]) {
  problems.push("The cases have changed since they were sealed");
}

const readingTexts = readdirSync(join(PRIVATE_FOLDER, "readings"), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .flatMap((entry) => privateTexts(join(entry.parentPath, entry.name)));
const findPrivate = (text: string) => [...findSecrets(puzzle, text), ...findLabeled(text, readingTexts)];

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 2 ** 30 });
for (const file of git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean)) {
  if (existsSync(file)) problems.push(...findPrivate(readFileSync(file, "utf8")).map((secret) => `${file} contains ${secret}`));
}
problems.push(...findPrivate(git("log", "--all", "--patch", "--format=%B")).map((secret) => `Git history contains ${secret}`));

console.log(problems.join("\n") || "Sealed cases unchanged. The winning rule scores 10. No private text in public files or Git history.");
process.exitCode = problems.length > 0 ? 1 : 0;

/** Every sentence in a reading file, labeled by where it is. IDs and other short values are too common to search for. */
function privateTexts(file: string) {
  const texts: { label: string; text: string }[] = [];
  const collect = (value: unknown, label: string) => {
    if (typeof value === "string") texts.push({ label, text: value });
    else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) if (key !== "covers") collect(child, `${label} ${key}`);
    }
  };
  const content = readFileSync(file, "utf8");
  collect(file.endsWith(".json") ? JSON.parse(content) : content.split("\n"), basename(file));
  return texts.filter(({ text }) => text.replace(/[^\p{L}\p{N}]/gu, "").length >= 15);
}
