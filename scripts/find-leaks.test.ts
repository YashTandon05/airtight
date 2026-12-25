import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { findLeaks, sealCases } from "./find-leaks.ts";

// The practice puzzle stands in for a private one: nothing in the temporary repository mentions it yet.
const puzzle = { ...practice, salt: "marmalade-lighthouse-salt" };
const rules = {
  rules: [
    { rule: "Purple giraffes must whistle before they enter.", covers: "Whether whistling counts as asking first" },
    { rule: "No hats.", covers: "Direct ban" },
  ],
};
let start: string;
let folder: string;

beforeAll(() => {
  // Inside a Git hook these point at the real repository, whatever the working folder is.
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) vi.stubEnv(name, undefined);
  folder = start = mkdtempSync(join(tmpdir(), "airtight-leaks-"));
  git("init", "--quiet", "--initial-branch=main", "--template=");
  add(".gitignore", "/private/\n");
  commit("Start");
  add("private/puzzles/tower.json", JSON.stringify(puzzle));
  add("private/readings/tower/rules.json", JSON.stringify(rules));
  add("private/readings/tower/notes.md", "The giraffe slept through the storm. The keeper forgot the marmalade.\nTook it. No note. Never asked.\n");
  add("private/notes.md", "The seventh case is about a stolen lighthouse.\n");
});
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "airtight-leaks-"));
  cpSync(start, folder, { recursive: true });
});
afterEach(() => rmSync(folder, { recursive: true }));
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(start, { recursive: true });
});

function git(...args: string[]) {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"];
  return execFileSync("git", [...identity, ...args], { cwd: folder, encoding: "utf8", stdio: "pipe" }).trim();
}

function add(path: string, content: string | Buffer) {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), content);
}

function commit(message: string) {
  git("add", "--all");
  git("commit", "--quiet", "--message", message);
}

const leaks = (pushed: string[] = []) =>
  findLeaks({ repository: folder, privateFolder: join(folder, "private"), seals: { tower: sealCases(puzzle) }, pushed });

test("a repository without private text has no leaks", () => {
  expect(leaks()).toEqual([]);
});

test.each([
  ["a reading rule", rules.rules[0].rule, "private/readings/tower/rules.json rules 0 rule"],
  ["a very short reading rule", rules.rules[1].rule, "private/readings/tower/rules.json rules 1 rule"],
  ["why a rule was chosen", rules.rules[0].covers, "private/readings/tower/rules.json rules 0 covers"],
  ["one sentence from a longer note", "The keeper forgot the marmalade.", "private/readings/tower/notes.md line 1"],
  ["a line of very short sentences", "Took it. No note. Never asked.", "private/readings/tower/notes.md line 2"],
  ["a line from the private notes", "The seventh case is about a stolen lighthouse.", "private/notes.md line 1"],
  ["the winning rule", practice.winning.rule, "private/puzzles/tower.json winning rule"],
  ["a rule in escaped HTML", "Purple giraffes&nbsp;must whistle&#39; before they enter", "private/readings/tower/rules.json rules 0 rule"],
  ["the salt that keeps a seal from being guessed", puzzle.salt, "private/puzzles/tower.json salt"],
])("finds %s", (_, text, label) => {
  add("page.md", `Some words. ${text}`);
  expect(leaks()).toEqual([`page.md contains ${label}`]);
});

test("finds targets and verdicts listed by case", () => {
  add("targets.json", JSON.stringify(practice.cases.map(({ id, target }) => ({ id, target }))));
  add("grouped.md", `Banned: ${practice.cases[0].id}, ${practice.cases[1].id}`);
  expect(leaks()).toEqual(["grouped.md contains verdicts by case ID", "targets.json contains verdicts by case ID"]);
});

test("ignores short category names, and case IDs far from any verdict", () => {
  add("page.md", `Direct ban. Case ${practice.cases[0].id} ${"is about an umbrella and ".repeat(5)} some umbrellas are allowed.`);
  expect(leaks()).toEqual([]);
});

test("finds text in a commit that was later undone, even in a binary file", () => {
  add("page.bin", Buffer.from(rules.rules[0].rule, "utf16le"));
  commit("Add");
  rmSync(join(folder, "page.bin"));
  commit("Remove");
  expect(leaks()).toEqual(["Git history contains private/readings/tower/rules.json rules 0 rule"]);
});

test("finds text added while merging a branch that isn't checked out", () => {
  git("checkout", "--quiet", "-b", "side");
  git("commit", "--quiet", "--allow-empty", "--message", "Side");
  git("checkout", "--quiet", "-b", "merged", "main");
  git("commit", "--quiet", "--allow-empty", "--message", "Main");
  git("merge", "--quiet", "--no-ff", "--no-commit", "side");
  add("page.md", rules.rules[0].rule);
  commit("Merge");
  git("checkout", "--quiet", "main");
  expect(leaks()).toEqual(["Git history contains private/readings/tower/rules.json rules 0 rule"]);
});

test("finds text in a tag message", () => {
  git("tag", "--annotate", "v1", "--message", rules.rules[0].rule);
  expect(leaks()).toEqual(["Git history contains private/readings/tower/rules.json rules 0 rule"]);
});

test("finds text in a pushed commit that no branch contains", () => {
  git("commit", "--quiet", "--allow-empty", "--message", rules.rules[0].rule);
  const pushed = git("rev-parse", "HEAD");
  git("reset", "--quiet", "--hard", "HEAD~1");
  expect(leaks([pushed])).toEqual(["Git history contains private/readings/tower/rules.json rules 0 rule"]);
});

test("refuses private files that Git tracks or once tracked", () => {
  add("private/plan.txt", "Hi");
  git("add", "--force", "private/plan.txt");
  expect(leaks()).toEqual(["Git tracks private/plan.txt"]);
  git("commit", "--quiet", "--message", "Add");
  git("rm", "--quiet", "private/plan.txt");
  git("commit", "--quiet", "--message", "Remove");
  expect(leaks()).toEqual(["Git history contains private/plan.txt"]);
});

test("a worktree inside the repository doesn't stop the check", () => {
  git("worktree", "add", "--quiet", "trees/nested", "-b", "nested");
  expect(leaks()).toEqual([]);
});

test("a missing puzzle or readings folder is a problem, because its text can't be searched for", () => {
  rmSync(join(folder, "private/puzzles/tower.json"));
  rmSync(join(folder, "private/readings"), { recursive: true });
  expect(leaks()).toEqual(["private/puzzles/tower.json is missing", "private/readings is missing"]);
});

test("a clone without the private folder has nothing to search for", () => {
  rmSync(join(folder, "private"), { recursive: true });
  expect(leaks()).toEqual([]);
});

test("searches for the text of every private puzzle", () => {
  const { id, situation } = practice.cases[0];
  add("private/puzzles/draft.json", JSON.stringify({ ...puzzle, cases: [{ id: "x9", situation: "A penguin borrows the lighthouse ladder.", target: "allowed" }] }));
  add("page.md", `${situation} A penguin borrows the lighthouse ladder.`);
  expect(leaks().filter((leak) => leak.includes(" case "))).toEqual(["page.md contains private/puzzles/draft.json case x9", `page.md contains private/puzzles/tower.json case ${id}`]);
});

test("an unreadable private file is a problem that doesn't show its text", () => {
  add("private/readings/tower/rules.json", '[{"rule":"Purple giraffes must whistle", oops}]');
  add("private/puzzles/draft.json", '{"rule":"Purple giraffes must whistle"}');
  expect(leaks()).toEqual(["private/puzzles/draft.json isn't a valid puzzle", "private/readings/tower/rules.json isn't valid JSON"]);
});

test("notices a sealed case that changed", () => {
  const changed = { ...puzzle, cases: puzzle.cases.map((c, i) => (i === 0 ? { ...c, situation: "Something else happened by the door." } : c)) };
  add("private/puzzles/tower.json", JSON.stringify(changed));
  expect(leaks()).toEqual(["The cases in private/puzzles/tower.json have changed since they were sealed"]);
});
