import { setTimeout as sleep } from "node:timers/promises";
import { beforeEach, expect, test } from "vitest";
import { answer, numberedCases } from "../../scripts/judge-examples.ts";
import { simulateJudge, usage } from "../../tests/simulated-judge.ts";
import { paidJudge } from "../server/judge.ts";
import { evaluate } from "./evaluate.ts";
import type { Readings } from "./readings.ts";

const cases = numberedCases("2", "4", "6", "8", "10");
const ids = cases.map(({ id }) => id);
const puzzle = { setting: "A study room", cases, bannedForms: ["reserve"] };
const rules = [{ id: "time", rule: "Leave after 30 minutes." }];

function allowAll(rules: { id: string }[]) {
  return rules.flatMap(({ id }) => ids.map((caseId) => ({ ruleId: id, caseId, verdict: "allowed" as const })));
}

let judge: Awaited<ReturnType<typeof simulateJudge>>;
beforeEach(async () => void (judge = await simulateJudge()));

test("reject a missing or fractional run count before making any calls", async () => {
  for (const runs of [0, -1, NaN, Infinity, 1.5]) {
    await expect(evaluate(judge, puzzle, rules, runs)).rejects.toThrow(/run count/i);
  }
  expect(judge.sent).toEqual([]);
});

test("an incomplete reading costs time and money but earns no score, matches or repeatability credit", async () => {
  const short = answer();
  short.verdicts.pop();
  const replies = [answer(), short, answer()];
  judge.reply = async () => {
    await sleep(15);
    return { answer: replies.shift(), usage };
  };
  const report = await evaluate(judge, puzzle, rules, 3, { verdicts: allowAll(rules), pairs: [] });
  expect(report.readings[1]).toMatchObject({ status: "invalid", run: 2, charged: 15_000 });
  expect(report.readings[1]).not.toHaveProperty("score");
  expect(report.readings[1].elapsedMs).toBeGreaterThanOrEqual(10);
  expect(report).toMatchObject({
    invalid: 1, charged: 45_000, unconfirmed: 0,
    human: { cases: { matches: 20, total: 30 }, judgments: { matches: 2, total: 3 } },
    repeatability: { cases: { matches: 0, total: 10 }, rules: { matches: 0, total: 1 }, changes: [] },
  });
});

test("compare verified paraphrases within each run, including different verdicts with equal scores", async () => {
  const variants = [
    ...rules,
    { id: "half", rule: "Leave after half an hour." },
    { id: "other", rule: "Stand up after half an hour." },
  ];
  const half = [answer("1", "2"), answer("2")];
  judge.reply = (rule) => ({ answer: rule === variants[1].rule ? half.shift() : answer(), usage });
  const report = await evaluate(judge, puzzle, variants, 2, {
    verdicts: allowAll(variants),
    pairs: [
      { ruleIds: ["time", "half"], sameMeaning: true },
      { ruleIds: ["time", "other"], sameMeaning: false },
    ],
  });
  expect(report.paraphrases).toEqual({
    compared: 2, skipped: 0, scoreChanges: 1,
    changes: [
      { ruleIds: ["time", "half"], run: 1, caseIds: ["1", "2"], scores: [5, 5] },
      { ruleIds: ["time", "half"], run: 2, caseIds: ["2"], scores: [5, 6] },
    ],
  });
  expect(report.human).toMatchObject({ cases: { matches: 57, total: 60 }, judgments: { matches: 4, total: 6 } });
  expect(report.repeatability).toMatchObject({ cases: { matches: 29, total: 30 }, rules: { matches: 2, total: 3 } });
});

test("an unknown bill stays separate from charges and a refusal stops the run without losing prior results", async () => {
  // Each call holds over $2.50. The first costs $0.01 and the second never reports usage.
  let sent = 0;
  const costly = paidJudge({
    prices: { costly: { input: 1, output: 10_000 } },
    async send() {
      if (++sent === 1) return { answer: answer(), usage: { inputTokens: 0, outputTokens: 1 } };
      throw new Error("Do not quote this provider error");
    },
  }, (input) => ({ model: "costly", input: JSON.stringify(input), maxOutputTokens: 300 }));
  const report = await evaluate(costly, puzzle, rules, 4);
  expect(report).toMatchObject({
    charged: 10_000, unconfirmed: 1, invalid: 1,
    readings: [{ score: 5 }, { run: 2, status: "invalid", charged: null }],
    stopped: { run: 3, ruleId: "time", reason: "over budget" },
  });
  expect(JSON.stringify(report)).not.toContain("Do not quote");
  expect(sent).toBe(2);
});

test("check the whole batch against the play limits before paying for the first reading", async () => {
  for (const rule of ["Reserve a desk.", "word ".repeat(16), "a".repeat(121), "<b>Sit</b>"]) {
    await expect(evaluate(judge, puzzle, [...rules, { id: "bad", rule }], 1)).rejects.toThrow(/bad/);
  }
  expect(judge.sent).toEqual([]);
});

test("an ambiguous rule, case or reference ID cannot count as a comparison", async () => {
  const verdicts = allowAll(rules);
  await expect(evaluate(judge, puzzle, [...rules, { id: "time", rule: "Stand." }], 1)).rejects.toThrow(/rule/i);
  await expect(evaluate(judge, { ...puzzle, cases: [...cases.slice(1), cases[1]] }, rules, 1)).rejects.toThrow(/case/i);
  for (const incomplete of [verdicts.slice(1), [...verdicts, verdicts[0]], [...verdicts.slice(1), verdicts[1]]]) {
    await expect(evaluate(judge, puzzle, rules, 1, { verdicts: incomplete, pairs: [] })).rejects.toThrow(/reference/i);
  }
  expect(judge.sent).toEqual([]);
});

test("a paraphrase needs one decision about two distinct wordings before the judge reads either", async () => {
  const variants = [...rules, { id: "half", rule: "Leave after half an hour." }];
  const verdicts = allowAll(variants);
  const pair: Readings["pairs"][number] = { ruleIds: ["time", "half"], sameMeaning: true };
  const ambiguous: Readings["pairs"][] = [
    [{ ruleIds: ["time", "time"], sameMeaning: true }],
    [{ ruleIds: ["time", "missing"], sameMeaning: true }],
    [pair, { ruleIds: ["half", "time"], sameMeaning: true }],
    [pair, { ruleIds: ["time", "half"], sameMeaning: false }],
  ];
  for (const pairs of ambiguous) {
    await expect(evaluate(judge, puzzle, variants, 1, { verdicts, pairs })).rejects.toThrow(/pair/i);
  }
  variants[1].rule = variants[0].rule;
  await expect(evaluate(judge, puzzle, variants, 1, { verdicts, pairs: [pair] })).rejects.toThrow(/wording/i);
  expect(judge.sent).toEqual([]);
});
