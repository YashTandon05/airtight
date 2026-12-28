// Saves this checkout's puzzle in the database in DATABASE_URL, for a host to open new days with: `npm run save:puzzle`.
// It prints the puzzle's ID and nothing else from it.
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { loadPuzzle, PRACTICE_PUZZLE, puzzleFile, savePuzzle } from "../src/server/load-puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { sealCases } from "./find-leaks.ts";

const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

try {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first. The local database gets its puzzle from a file.");
  const puzzle = loadPuzzle();
  const file = puzzleFile();
  // People checked the judge on the sealed cases. The practice puzzle is public, so it has no seal.
  if (file !== resolve(PRACTICE_PUZZLE)
      && sealCases({ ...readJson(file), cases: puzzle.cases }) !== readJson("puzzles/seals.json")[basename(file, ".json")]) {
    throw new Error(`The cases in ${basename(file)} don't match a seal in puzzles/seals.json.`);
  }
  await transaction((db) => savePuzzle(db, puzzle));
  // An idle database connection would keep the program open for ten more seconds.
  process.stdout.write(`New days will open with ${puzzle.id}.\n`, () => process.exit());
} catch (error) {
  const { message, code } = error as NodeJS.ErrnoException;
  console.error(message || code);
  process.exit(1);
}
