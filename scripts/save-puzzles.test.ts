import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { transaction } from "../src/server/postgres.ts";
import { rotation } from "../src/server/rotation.ts";
import { standIns } from "../tests/stand-ins.ts";
import { sealCases } from "./find-leaks.ts";

type Files = Record<string, object | string>;
const [baskets, helmets, kites] = standIns.map((puzzle) => ({ ...puzzle, salt: "Any old salt" }));
const seals = { baskets: sealCases(baskets), helmets: sealCases(helmets) };
const sealed: Files = { "private/puzzles/baskets.json": baskets, "private/puzzles/helmets.json": helmets, "puzzles/seals.json": seals };

/** Runs the command in a checkout with these files. Without a real database, it can only get as far as refusing. */
function savePuzzles(files: Files, DATABASE_URL = "postgres://nobody@127.0.0.1:1/nowhere") {
  const cwd = mkdtempSync(join(tmpdir(), "airtight-"));
  onTestFinished(() => rmSync(cwd, { recursive: true }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), typeof content === "string" ? content : JSON.stringify(content));
  }
  return spawnSync(process.execPath, [resolve("scripts/save-puzzles.ts")], {
    cwd, encoding: "utf8", env: { ...process.env, DATABASE_URL, AIRTIGHT_PUZZLE_FILE: undefined },
  });
}

test.runIf(process.env.TEST_DATABASE_URL)("every sealed puzzle goes into rotation, and the command prints only IDs", async () => {
  const inRotation = async () => (await transaction(rotation)).map(({ pack }) => pack.id);
  const clone = savePuzzles({ "puzzles/practice-umbrellas.json": practice, "puzzles/seals.json": seals }, process.env.DATABASE_URL);
  expect(clone).toMatchObject({ status: 0, stderr: "", stdout: `In rotation: ${practice.id}\n` });
  expect(await inRotation()).toEqual([practice.id]);

  const saved = savePuzzles({ ...sealed, "private/puzzles/kites.json": kites }, process.env.DATABASE_URL);
  expect(saved).toMatchObject({ status: 0, stderr: "", stdout: `\
In rotation: ${baskets.id}, ${helmets.id}
Left out: kites.json, which has no seal in puzzles/seals.json
` });
  expect(await inRotation()).toEqual([baskets.id, helmets.id]);

  const incomplete = savePuzzles({ ...sealed, "private/puzzles/helmets.json": { ...helmets, examples: [] } }, process.env.DATABASE_URL);
  expect(incomplete).toMatchObject({ status: 1, stdout: "" });
  expect(await inRotation()).toEqual([baskets.id, helmets.id]);
});

const [first, ...others] = helmets.cases;
test.each<[string, Files, RegExp]>([
  ["whose case changed after it was sealed", { "private/puzzles/helmets.json": { ...helmets, cases: [{ ...first, situation: "Purple giraffes whistle." }, ...others] } },
    /^The cases in helmets\.json have changed since they were sealed\.\n$/],
  ["whose winning rule doesn't score 10", { "private/puzzles/helmets.json": { ...helmets, winning: helmets.examples[1] } },
    /helmets\.json is not playable: The winning rule scores 7\n$/],
  ["that isn't valid JSON", { "private/puzzles/helmets.json": '{ "rule": Purple giraffes must whistle }' }, /helmets\.json isn't valid JSON\.\n$/],
  ["that's missing", { "puzzles/seals.json": { ...seals, kites: sealCases(kites) } }, /kites\.json is missing\.\n$/],
])("one private puzzle %s keeps them all out, and the command quotes nothing from it", (_, broken, problem) => {
  const refused = savePuzzles({ ...sealed, ...broken });
  expect(refused).toMatchObject({ status: 1, stdout: "", stderr: expect.stringMatching(problem) });
  expect(refused.stderr).not.toContain("Purple");
});

test("with private puzzles but no seal, the command refuses instead of emptying the rotation", () => {
  const refused = savePuzzles({ ...sealed, "puzzles/seals.json": {} });
  expect(refused).toMatchObject({ status: 1, stdout: "", stderr: "No private puzzle has a seal in puzzles/seals.json.\n" });
});

test("without a database to save them in, the command says so and fails", () => {
  expect(savePuzzles(sealed, "")).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("DATABASE_URL") });
});
