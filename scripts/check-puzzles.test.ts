import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { transaction } from "../src/server/postgres.ts";
import { reading } from "../tests/openai-response.ts";
import { standIns } from "../tests/puzzles.ts";
import { checkPuzzles } from "./puzzle-check.ts";
import { findSecrets } from "./puzzle-secrets.ts";

const [basket, helmet, kite] = standIns;

test("a winning rule that the live judge misreads shows which cases went wrong, and a failed call never counts as a score", async () => {
  await transaction(async (db) => {
    await db.query("truncate ledger, paid_calls");
    await db.query("insert into ledger default values");
  });
  const transport: typeof fetch = async (_, init) => {
    const { rule } = JSON.parse(JSON.parse(String(init?.body)).input);
    if (rule === kite.winning.rule) return new Response("{}", { status: 500 });
    return rule === basket.winning.rule ? reading(practice.winning.judgment.verdicts) : reading();
  };
  const checks = [basket, helmet, kite].map((puzzle) => ({ puzzle, rule: puzzle.winning.rule }));
  const results = await checkPuzzles(checks, { key: "test", transport });
  expect(results.map(({ line, score }) => [line, score])).toEqual([
    ["basket-stand-in: 10/10", 10],
    ["helmet-stand-in: 7/10; allowed in error: u01, u04; banned in error: u03", 7],
    ["kite-stand-in: no complete reading", undefined],
  ]);
});

test("without --paid it only prints a plan, which quotes nothing from the puzzles", () => {
  const cwd = mkdtempSync(join(tmpdir(), "airtight-"));
  onTestFinished(() => rmSync(cwd, { recursive: true }));
  mkdirSync(join(cwd, "private/puzzles"), { recursive: true });
  for (const puzzle of [basket, helmet]) writeFileSync(join(cwd, `private/puzzles/${puzzle.id}.json`), JSON.stringify(puzzle));
  const check = (...args: string[]) => spawnSync(process.execPath, [resolve("scripts/check-puzzles.ts"), ...args], {
    cwd, encoding: "utf8", env: { ...process.env, DATABASE_URL: "postgres://nobody@127.0.0.1:1/nowhere", OPENAI_API_KEY: "test-secret" },
  });

  const plan = check();
  expect(plan).toMatchObject({ status: 0, stderr: "", stdout: expect.stringMatching(
    /^2 readings by gpt-6\.1-terra for basket-stand-in, helmet-stand-in, at most \$0\.0\d+ of testing money\.\nPlan only\. No calls made\.\n$/) });
  expect(findSecrets(basket, plan.stdout)).toEqual([]);
  expect(check(helmet.id, "--rule", "Share them.").stdout).toMatch(/^1 reading by .+ for helmet-stand-in,/);
  expect(check("--rule", "Share them.")).toMatchObject({ status: 1, stderr: "Name the one puzzle that --rule is for.\n" });
});
