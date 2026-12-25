import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };

const start = process.cwd();
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "airtight-"));
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", undefined);
  vi.resetModules();
});
afterEach(() => {
  process.chdir(start);
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true });
});

/** Puts a playable puzzle at a path, titled so a test can tell which one loaded. */
function addPuzzle(path: string, title: string) {
  const file = join(folder, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...practice, title }));
}

async function titleLoadedFrom(checkout: string) {
  process.chdir(join(folder, checkout));
  const { loadPuzzle } = await import("./load-puzzle.ts");
  return loadPuzzle().title;
}

test("a Git worktree plays the private puzzle kept in the main checkout", async () => {
  addPuzzle("main/private/puzzles/office-fridge.json", "Private");
  addPuzzle("worktree/puzzles/practice-umbrellas.json", "Practice");
  writeFileSync(join(folder, "worktree/.git"), `gitdir: ${join(folder, "main")}/.git/worktrees/worktree\n`);
  expect(await titleLoadedFrom("worktree")).toBe("Private");
});

test("a clone without a private puzzle plays the practice one", async () => {
  addPuzzle("clone/puzzles/practice-umbrellas.json", "Practice");
  mkdirSync(join(folder, "clone/.git"));
  expect(await titleLoadedFrom("clone")).toBe("Practice");
});
