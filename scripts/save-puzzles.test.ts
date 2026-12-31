import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { transaction } from "../src/server/postgres.ts";
import { rotation } from "../src/server/rotation.ts";
import { standIns } from "../tests/puzzles.ts";
import { sealCases } from "./find-leaks.ts";

type Files = Record<string, object | string>;
const [baskets, helmets, kites] = standIns.map((puzzle) => ({ ...puzzle, salt: "Any old salt" }));
const seals = { baskets: sealCases(baskets), helmets: sealCases(helmets), kites: sealCases(kites) };
const lists: Files = { "puzzles/seals.json": seals, "puzzles/reviewed.json": ["baskets", "helmets"] };
const files: Files = {
  ...lists, "private/puzzles/baskets.json": baskets, "private/puzzles/helmets.json": helmets, "private/puzzles/kites.json": kites,
};

/** Runs the command in a checkout with these files. Without a real database, it can only get as far as refusing. */
function savePuzzles(checkout: Files, DATABASE_URL = "postgres://nobody@127.0.0.1:1/nowhere") {
  const cwd = mkdtempSync(join(tmpdir(), "airtight-"));
  onTestFinished(() => rmSync(cwd, { recursive: true }));
  for (const [path, content] of Object.entries(checkout)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), typeof content === "string" ? content : JSON.stringify(content));
  }
  return spawnSync(process.execPath, [resolve("scripts/save-puzzles.ts")], {
    cwd, encoding: "utf8", env: { ...process.env, DATABASE_URL, AIRTIGHT_PUZZLE_FILE: undefined },
  });
}

test.runIf(process.env.TEST_DATABASE_URL)("the reviewed puzzles go into rotation together, and the command prints only names", async () => {
  const save = (checkout: Files) => savePuzzles(checkout, process.env.DATABASE_URL);
  const inRotation = async () => (await transaction(rotation)).map(({ pack }) => pack.id);
  const clone = { ...lists, "puzzles/practice-umbrellas.json": practice };
  expect(save(clone)).toMatchObject({ status: 0, stderr: "", stdout: `In rotation: ${practice.id}\n` });
  expect(await inRotation()).toEqual([practice.id]);

  expect(save(files)).toMatchObject({ status: 0, stderr: "", stdout: `\
In rotation: ${baskets.id}, ${helmets.id}
Left out: kites.json, which isn't in puzzles/reviewed.json
` });
  expect(await inRotation()).toEqual([baskets.id, helmets.id]);

  expect(save({ ...files, "private/puzzles/helmets.json": { ...helmets, examples: [] } })).toMatchObject({ status: 1, stdout: "" });
  // The practice puzzle's answers are public, so a clone mustn't put it in place of these.
  expect(save(clone)).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("no private puzzles") });
  expect(await inRotation()).toEqual([baskets.id, helmets.id]);
});

const [first, ...others] = helmets.cases;
test.each<[string, Files, RegExp]>([
  ["whose case changed after it was sealed", { "private/puzzles/helmets.json": { ...helmets, cases: [{ ...first, situation: "Purple giraffes whistle." }, ...others] } },
    /^The cases in helmets\.json have changed since they were sealed\.\n$/],
  ["without a seal", { "puzzles/seals.json": { baskets: seals.baskets } }, /^helmets\.json has no seal in puzzles\/seals\.json\.\n$/],
  ["whose winning rule doesn't score 10", { "private/puzzles/helmets.json": { ...helmets, winning: helmets.examples[1] } },
    /helmets\.json is not playable: The winning rule scores 7\n$/],
  ["without a winning rule", { "private/puzzles/helmets.json": { ...helmets, title: "Purple giraffes", winning: undefined } },
    /helmets\.json isn't a valid puzzle: [^]*winning\n$/],
  ["that isn't valid JSON", { "private/puzzles/helmets.json": '{ "rule": Purple giraffes must whistle }' }, /helmets\.json isn't valid JSON\.\n$/],
  ["that's missing", { "puzzles/reviewed.json": ["baskets", "helmets", "lanterns"], "puzzles/seals.json": { ...seals, lanterns: seals.kites } }, /lanterns\.json is missing\.\n$/],
])("one reviewed puzzle %s keeps them all out, and the command quotes nothing from it", (_, broken, problem) => {
  const refused = savePuzzles({ ...files, ...broken });
  expect(refused).toMatchObject({ status: 1, stdout: "", stderr: expect.stringMatching(problem) });
  expect(refused.stderr).not.toContain("Purple");
});

test("while no puzzle has been reviewed, the command refuses instead of emptying the rotation", () => {
  const refused = savePuzzles({ ...files, "puzzles/reviewed.json": [] });
  expect(refused).toMatchObject({ status: 1, stdout: "", stderr: "puzzles/reviewed.json names no puzzle yet.\n" });
});

test("without a database to save them in, the command says so and fails", () => {
  expect(savePuzzles(files, "")).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("DATABASE_URL") });
});
