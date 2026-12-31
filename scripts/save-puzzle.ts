// Saves this checkout's puzzle in the database in DATABASE_URL, for a host to open new days with: `npm run save:puzzle`.
// It prints the puzzle's ID and nothing else from it.
import { basename, resolve } from "node:path";
import { loadPuzzle, PRACTICE_PUZZLE, puzzleFile, readJson, savePuzzle } from "../src/server/load-puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { fail, finish } from "./command.ts";
import { sealCases } from "./find-leaks.ts";

try {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first. The local database gets its puzzle from a file.");
  const puzzle = loadPuzzle();
  const file = puzzleFile();
  const seals = readJson("puzzles/seals.json") as Record<string, string>;
  // People checked the judge on the sealed cases. The practice puzzle is public, so it has no seal.
  if (file !== resolve(PRACTICE_PUZZLE) && sealCases(readJson(file)) !== seals[basename(file, ".json")]) {
    throw new Error(`The cases in ${basename(file)} don't match a seal in puzzles/seals.json.`);
  }
  await transaction((db) => savePuzzle(db, puzzle));
  finish(`New days will open with ${puzzle.id}.`);
} catch (error) {
  fail(error);
}
