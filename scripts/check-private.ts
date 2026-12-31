// Checks private puzzles and readings without printing them: `npm run check:private`.
// The pre-push hook runs it with the Git objects being pushed, because CI never has the private files.
import { existsSync } from "node:fs";
import seals from "../puzzles/seals.json" with { type: "json" };
import { PRIVATE_FOLDER } from "../src/server/load-puzzle.ts";
import { findLeaks } from "./find-leaks.ts";

const problems = findLeaks({ repository: process.cwd(), privateFolder: PRIVATE_FOLDER, seals, pushed: process.argv.slice(2) });
const clean = existsSync(PRIVATE_FOLDER)
  ? `${Object.keys(seals).length} sealed puzzles, with their cases unchanged and a winning rule that scores 10. Found no private text in public files or Git history.`
  : "No private folder on this machine, so there is no text to search for.";
console.log(problems.join("\n") || clean);
process.exitCode = problems.length > 0 ? 1 : 0;
