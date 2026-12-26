import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import type { Readings, RuleSet } from "../src/readings/readings.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft, dispatch } from "../src/server/spending.ts";
import { compareJudges, comparisonPlan, comparisonSummary } from "./comparison.ts";

function examples() {
  const puzzle = puzzleSchema.parse(practice);
  const rules = Array.from({ length: 10 }, (_, i) => ({
    id: `example-${i}`, rule: i === 0 ? puzzle.winning.rule : `Take at most ${i} umbrellas.`, covers: "Synthetic",
  }));
  const ruleSet: RuleSet = { puzzleId: puzzle.id, rules, pairs: [["example-1", "example-2"]] };
  const readings: Readings = {
    reader: "synthetic", seenBefore: "Practice", puzzleId: puzzle.id, stage: "development",
    verdicts: rules.flatMap(({ id }) => puzzle.cases.map(({ id: caseId, target }) => ({
      ruleId: id, caseId, verdict: target,
    }))),
    pairs: [{ ruleIds: ruleSet.pairs[0], sameMeaning: true }],
  };
  const original = structuredClone(readings);
  for (const i of [33, 64]) {
    const v = original.verdicts[i];
    v.verdict = v.verdict === "allowed" ? "banned" : "allowed";
  }
  return { puzzle, ruleSet, readings, original };
}

let directory: string;
beforeEach(async () => {
  await transaction(async (db) => {
    await db.query("truncate ledger, paid_calls");
    await db.query("insert into ledger default values");
  });
  directory = mkdtempSync(join(tmpdir(), "comparison-"));
  return () => rmSync(directory, { recursive: true });
});

test("the no-call plan budgets both models and 40 future judgments even at the larger model's full limits", async () => {
  const plan = comparisonPlan(examples());
  expect(plan).toMatchObject({
    runs: 3, calls: 60, holdout: 2_520_000,
    models: [
      { model: "gpt-6-luna", price: { input: 0.1, output: 0.5 } },
      { model: "gpt-6.2-sol", price: { input: 2, output: 10 } },
    ],
  });
  expect(plan.development).toBeGreaterThan(945_000); // Just the output allowance costs $0.945.
  expect(plan.development + plan.holdout).toBeLessThan(5_000_000);
  expect(await budgetLeft("testing")).toBe(5_000_000);
});

test("check both sets of 100 decisions and even the last request before starting", () => {
  for (const version of ["readings", "original"] as const) {
    const data = examples();
    data[version].verdicts.pop();
    expect(() => comparisonPlan(data)).toThrow(/reference/i);
  }
  const mixed = examples();
  mixed.original.reader = "somebody else";
  expect(() => comparisonPlan(mixed)).toThrow(/reader/i);
  const extra = examples();
  extra.ruleSet.rules.push(extra.ruleSet.rules[0]);
  expect(() => comparisonPlan(extra)).toThrow(/ten rules/i);
  const large = examples();
  large.puzzle.setting = "é".repeat(8000);
  expect(() => comparisonPlan(large)).toThrow(/too large/i);
});

async function spend(amount: number) {
  await dispatch({ allowance: "testing" }, {
    prices: { earlier: { input: 1, output: amount } },
    send: async () => ({ usage: { inputTokens: 0, outputTokens: 1 } }),
  }, { model: "earlier", input: "", maxOutputTokens: 1 });
}

test("a missing ledger or even one millionth short for development plus holdout prevents both models", async () => {
  const data = examples();
  const plan = comparisonPlan(data);
  let calls = 0;
  const transport = async () => { calls++; return Response.error(); };
  await spend(5_000_000 - plan.development - plan.holdout + 1);
  await expect(compareJudges(data, { directory, key: "test", transport })).rejects.toThrow(/budget/i);
  await transaction((db) => db.query("truncate ledger"));
  await expect(compareJudges(data, { directory, key: "test", transport })).rejects.toThrow(/budget/i);
  expect(calls).toBe(0);
});

function response(model: string, answer: unknown) {
  return Response.json({
    model, status: "completed", service_tier: "default",
    usage: { input_tokens: 1000, output_tokens: 500 },
    output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(answer) }] }],
  });
}

test("both judges read the same ten rules three times, with no extra calls for the original or unaffected readings", async () => {
  const data = examples();
  const seen = new Map<string, string[]>();
  const transport: typeof fetch = async (_, init) => {
    const { model, ...request } = JSON.parse(String(init?.body));
    const inputs = seen.get(model) ?? [];
    inputs.push(JSON.stringify(request));
    seen.set(model, inputs);
    const verdicts = data.puzzle.cases.map(({ id, target }) => ({ caseId: id, verdict: target, reason: "Practice." }));
    if (model === "gpt-6-luna" && inputs.length === 5) {
      for (const v of verdicts.slice(0, 2)) v.verdict = v.verdict === "banned" ? "allowed" : "banned";
    }
    if (model === "gpt-6-luna" && inputs.length === 30) verdicts.pop();
    return response(model, { verdicts: verdicts.reverse() });
  };
  const report = await compareJudges(data, { directory, key: "test", transport });
  const inputs = seen.get("gpt-6-luna")!;
  expect(inputs).toEqual(seen.get("gpt-6.2-sol"));
  expect(inputs.map((item) => JSON.parse(JSON.parse(item).input).rule)).toEqual(
    data.ruleSet.rules.flatMap(({ rule }) => [rule, rule, rule]),
  );
  expect(report).toMatchObject({
    complete: true, charged: 220_500,
    models: [
      {
        model: "gpt-6-luna", invalid: 1, charged: 10_500,
        human: { cases: { matches: 288, total: 300 }, judgments: { matches: 28, total: 30 } },
        original: { cases: { matches: 282, total: 300 } },
        unaffected: { cases: { matches: 228, total: 240 } },
        repeatability: { cases: { matches: 88, total: 100 }, rules: { matches: 8, total: 10 } },
        paraphrases: { compared: 3, scoreChanges: 1 },
      },
      {
        model: "gpt-6.2-sol", invalid: 0, charged: 210_000,
        human: { cases: { matches: 300, total: 300 }, judgments: { matches: 30, total: 30 } },
        original: { cases: { matches: 294, total: 300 } },
        unaffected: { cases: { matches: 240, total: 240 } },
      },
    ],
  });
  expect(await budgetLeft("testing")).toBe(4_779_500);
  expect(await budgetLeft("play")).toBe(15_000_000);
  const text = comparisonSummary(report);
  expect(text).toContain("Synthetic");
  expect(text).toContain("288/300 verdicts");
  expect(text).toContain("28/30 whole judgments");
  expect(text).toContain("2 different verdicts");
  expect(text).toContain("88/100");
  expect(text).toContain("1/3 pairs");
  expect(text).toContain("2/30 verdicts changed");
  expect(text).toContain("282/300");
  expect(text).toContain("228/240");
  expect(text).toContain("1 invalid");
  expect(text).toMatch(/p95 \d+ ms/);
  expect(text).toContain("$0.220500");
  expect(text).not.toContain(data.puzzle.winning.rule);
  expect(text).not.toContain(data.puzzle.cases[0].situation);
});

test("another tester spending during the first call cannot push the next comparison call into the holdout", async () => {
  const data = examples();
  let calls = 0;
  const report = await compareJudges(data, { directory, key: "test", transport: async () => {
    if (++calls === 1) await spend(2_479_000); // Leaves $2.521 before the first call settles.
    return response("gpt-6-luna", data.puzzle.winning.judgment);
  } });
  expect(calls).toBe(1);
  expect(report).toMatchObject({
    complete: false, charged: null,
    models: [{ stopped: { reason: "over budget" }, charged: 350, readings: [{ score: 10 }] }],
  });
  expect(await budgetLeft("testing")).toBe(2_520_650);
});

test("unknown billing stops immediately and keeps the call ID separate from settled charges", async () => {
  let calls = 0;
  const data = examples();
  const report = await compareJudges(data, { directory, key: "test", transport: async () => {
    if (++calls === 1) return response("gpt-6-luna", data.puzzle.winning.judgment);
    return Response.json({ error: { message: "Do not save this error text" } }, { status: 429 });
  } });
  expect(calls).toBe(2);
  expect(report).toMatchObject({
    complete: false, charged: null,
    models: [{
      invalid: 1, unconfirmed: 1, charged: 350,
      readings: [{ status: "scored" }, { status: "invalid", charged: null, callId: expect.any(String), httpStatus: 429 }],
    }],
  });
  expect(JSON.stringify(report)).not.toContain("Do not save");
  expect(comparisonSummary(report)).toContain("No final total");
});

test("the first reading is saved before the next call, with enough evidence to review it offline", async () => {
  const data = examples();
  let calls = 0, savedBeforeSecond = "";
  const attempts = () => readFileSync(join(directory, "readings.jsonl"), "utf8");
  const transport = async () => {
    if (++calls === 1) return response("gpt-6-luna", data.puzzle.winning.judgment);
    savedBeforeSecond = attempts();
    throw new Error("Private error");
  };
  const options = { directory, key: "test-secret", transport };
  await compareJudges(data, options);
  const first = JSON.parse(savedBeforeSecond.trim());
  expect(first).toMatchObject({
    model: "gpt-6-luna", ruleId: "example-0", run: 1, score: 10,
    elapsedMs: expect.any(Number), usage: { inputTokens: 1000, outputTokens: 500 },
    reasons: expect.any(Object), verdicts: expect.any(Object),
  });
  expect(attempts().trim().split("\n")).toHaveLength(2);
  const report = readFileSync(join(directory, "report.json"), "utf8");
  expect(JSON.parse(report)).toMatchObject({
    complete: false, charged: null, source: "synthetic",
    plan: { runs: 3, instructionsVersion: expect.stringMatching(/^[a-f0-9]{64}$/), scoringVersion: expect.any(String),
      settings: { max_output_tokens: 3000, reasoning: { effort: "low" } } },
    references: { readers: 1, decisions: 100, revisedRules: 2, revisedDecisions: 2 },
  });
  expect(report + attempts()).not.toMatch(/test-secret|Private error/);
  // The private text checker would quite rightly reject a verbatim copy in public judge.ts.
  expect(report).not.toContain("Missing facts alone");
  await expect(compareJudges(data, options)).rejects.toThrow();
  expect(calls).toBe(2);
});

test("the default command can plan without credentials and never starts the paid run", () => {
  const run = spawnSync(process.execPath, ["scripts/compare-judges.ts"], {
    encoding: "utf8", env: { ...process.env, DATABASE_URL: "unreachable", OPENAI_API_KEY: "test-secret" },
  });
  expect([0, 1]).toContain(run.status);
  expect((run.stdout + run.stderr).includes("test-secret")).toBe(false);
  if (run.status === 0) {
    expect(run.stdout.includes("60 calls")).toBe(true);
    expect(run.stdout.includes("40 holdout")).toBe(true);
    expect(run.stdout.includes("No calls made")).toBe(true);
  } else {
    expect(run.stderr.includes("private development")).toBe(true);
  }
});

test("report token cost separately from the ledger rounding each charge up", async () => {
  const data = examples();
  const report = await compareJudges(data, {
    directory, key: "test",
    transport: async (_, init) => {
      const { model } = JSON.parse(String(init?.body));
      const body = await response(model, data.puzzle.winning.judgment).json();
      body.usage.input_tokens = 1001;
      return Response.json(body);
    },
  });
  // Luna costs $0.0003501 per call. The ledger rounds that up to $0.000351.
  expect(report.charged).toBe(220_590);
  expect(comparisonSummary(report)).toContain("$0.220563");
});

test.each([
  { input_tokens: 16_501, output_tokens: 20 },
  { input_tokens: 100, output_tokens: 3_001 },
])("when usage breaks a token bound, settle the bill and stop the comparison", async (usage) => {
  const data = examples();
  let calls = 0;
  const report = await compareJudges(data, { directory, key: "test", transport: async () => {
    calls++;
    const body = await response("gpt-6-luna", data.puzzle.winning.judgment).json();
    return Response.json({ ...body, usage });
  } });
  expect(calls).toBe(1);
  expect(report).toMatchObject({
    complete: false, charged: null, models: [{ stopped: { reason: "token bound exceeded" }, unconfirmed: 0 }],
  });
  expect(await budgetLeft("testing")).toBeLessThan(5_000_000);
});

test("a failed settlement preserves provider usage and the same request ID without claiming a charge", async () => {
  const data = examples();
  let requestId: string | null = null;
  // Let the isolated test ledger accept reservations but reject bills.
  await transaction((db) => db.query("alter table paid_calls add constraint reject_bills check (charged is null)"));
  try {
    const report = await compareJudges(data, { directory, key: "test", transport: async (_, init) => {
      requestId = new Headers(init?.headers).get("X-Client-Request-Id");
      return response("gpt-6-luna", data.puzzle.winning.judgment);
    } });
    expect(requestId).toBeTruthy();
    expect(report).toMatchObject({
      charged: null, tokenCost: null, complete: false,
      models: [{
        charged: 0, unconfirmed: 1, tokenCost: null,
        readings: [{ charged: null, callId: requestId, usage: { inputTokens: 1000, outputTokens: 500 } }],
      }],
    });
    expect(await budgetLeft("testing")).toBeLessThan(4_998_500);
  } finally {
    await transaction((db) => db.query("alter table paid_calls drop constraint reject_bills"));
  }
});
