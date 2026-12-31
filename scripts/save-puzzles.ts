// Puts the sealed private puzzles in rotation, in the database in DATABASE_URL: `npm run save:puzzles`. If one of them isn't
// ready, it saves none. A clone without private puzzles saves the practice one. It prints IDs and file names, never a puzzle.
import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { loadPuzzle, PRACTICE_PUZZLE, PRIVATE_FOLDER, readJson } from "../src/server/load-puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { rotation, savePuzzles } from "../src/server/rotation.ts";
import { fail, finish } from "./command.ts";
import { sealCases } from "./find-leaks.ts";

try {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first. The local database gets its puzzle from a file.");
  const folder = join(PRIVATE_FOLDER, "puzzles");
  const files = existsSync(folder) ? readdirSync(folder) : [];
  const seals = readJson("puzzles/seals.json") as Record<string, string>;
  const puzzles = files.length ? Object.entries(seals).map(([name, seal]) => loadSealed(join(folder, `${name}.json`), seal)) : [loadPuzzle(PRACTICE_PUZZLE)];
  if (!puzzles.length) throw new Error("No private puzzle has a seal in puzzles/seals.json.");

  const saved = await transaction(async (db) => {
    await savePuzzles(db, puzzles);
    return rotation(db);
  });
  const unsealed = files.filter((file) => !(basename(file, ".json") in seals));
  finish([
    `In rotation: ${saved.map(({ pack }) => pack.id).join(", ")}`,
    ...unsealed.map((file) => `Left out: ${file}, which has no seal in puzzles/seals.json`),
  ].join("\n"));
} catch (error) {
  fail(error);
}

/** Cases are sealed before anyone writes a rule for them, so a later change could have made them fit the rule. */
function loadSealed(file: string, seal: string) {
  const puzzle = loadPuzzle(file);
  if (sealCases(readJson(file)) !== seal) throw new Error(`The cases in ${basename(file)} have changed since they were sealed.`);
  return puzzle;
}
