// Puts the reviewed private puzzles in rotation, in the database in DATABASE_URL, and takes any others out: `npm run save:puzzles`.
// If one of them isn't ready, it changes nothing. A clone without private puzzles saves the practice one. It prints names only.
import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { loadPuzzle, PRACTICE_PUZZLE, PRIVATE_PUZZLES, readJson } from "../src/server/load-puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { rotation, savePuzzles } from "../src/server/rotation.ts";
import { fail, finish } from "./command.ts";
import { sealCases } from "./find-leaks.ts";

try {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first. The local database gets its puzzle from a file.");
  const files = existsSync(PRIVATE_PUZZLES) ? readdirSync(PRIVATE_PUZZLES) : [];
  const seals = readJson("puzzles/seals.json") as Record<string, string>;
  const reviewed = readJson("puzzles/reviewed.json") as string[];
  const puzzles = files.length ? reviewed.map((name) => loadSealed(`${name}.json`, seals[name])) : [loadPuzzle(PRACTICE_PUZZLE)];
  if (!puzzles.length) throw new Error("puzzles/reviewed.json names no puzzle yet.");

  const saved = await transaction(async (db) => {
    if (!files.length && (await rotation(db)).some(({ pack }) => pack.id !== puzzles[0].id)) {
      throw new Error("This checkout has no private puzzles. Saving the practice one would take the others out of rotation.");
    }
    await savePuzzles(db, puzzles);
    return rotation(db);
  });
  finish([
    `In rotation: ${saved.map(({ pack }) => pack.id).join(", ")}`,
    ...files.filter((file) => !reviewed.includes(basename(file, ".json"))).map((file) => `Left out: ${file}, which isn't in puzzles/reviewed.json`),
  ].join("\n"));
} catch (error) {
  fail(error);
}

/** Cases are sealed before anyone writes a rule for them, so a later change could have made them fit the rule. */
function loadSealed(file: string, seal?: string) {
  if (!seal) throw new Error(`${file} has no seal in puzzles/seals.json.`);
  const path = join(PRIVATE_PUZZLES, file);
  const puzzle = loadPuzzle(path);
  if (sealCases(readJson(path)) !== seal) throw new Error(`The cases in ${file} have changed since they were sealed.`);
  return puzzle;
}
