import { setTimeout as sleep } from "node:timers/promises";
import { beforeEach, expect, test } from "vitest";
import { simulateJudge, usage } from "../../tests/simulated-judge.ts";
import type { SealedCase } from "../game/score.ts";
import { paidJudge } from "../server/judge.ts";
import { evaluate } from "./evaluate.ts";

const ids = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
const cases: SealedCase[] = ids.map((id) => ({
  id, situation: `Action ${id}`, target: ["2", "4", "6", "8", "10"].includes(id) ? "banned" : "allowed",
}));
const puzzle = { setting: "A study room", cases, bannedForms: ["reserve"] };
const rules = [{ id: "time", rule: "Leave after 30 minutes." }];

function answer(...banned: string[]) {
  return {
    verdicts: ids.map((caseId) => ({
      caseId, verdict: banned.includes(caseId) ? "banned" : "allowed", reason: `Reading of case ${caseId}`,
    })),
  };
}

let judge: Awaited<ReturnType<typeof simulateJudge>>;
beforeEach(async () => void (judge = await simulateJudge()));

test("the two 8/10 judgments agree only on cases 1–6, even if the second arrives backwards", async () => {
  const a = answer("2", "4", "6", "8", "9");
  const b = answer("2", "4", "6", "7", "10");
  b.verdicts.reverse();
  const replies = [a, b];
  judge.reply = () => ({ answer: replies.shift(), usage });

  const report = await evaluate(judge, puzzle, rules, 2);
  expect(report.readings).toMatchObject([{ score: 8 }, { score: 8 }]);
  expect(report.repeatability).toEqual({
    cases: { matches: 6, total: 10 },
    rules: { matches: 0, total: 1 },
    changes: [{ ruleId: "time", caseIds: ["7", "8", "9", "10"] }],
  });
});

test("the library rule scores 4/10 and agrees with all ten reference verdicts", async () => {
  const library = {
    setting: "Library arithmetic only",
    bannedForms: [],
    cases: cases.map(({ id, situation }): SealedCase => ({
      id, situation, target: ["2", "3", "4", "6", "9"].includes(id) ? "banned" : "allowed",
    })),
  };
  const reference = ids.toReversed().map((caseId) => ({
    ruleId: "library", caseId, verdict: ["6", "7", "10"].includes(caseId) ? "banned" as const : "allowed" as const,
  }));
  judge.reply = () => ({ answer: answer("6", "7", "10"), usage });
  const report = await evaluate(judge, library, [
    { id: "library", rule: "Student on seat: mocks, lectures, make notes, atleast 50mins per 60" },
  ], 1, { verdicts: reference, pairs: [] });
  expect(report.readings).toMatchObject([{ score: 4 }]);
  expect(report.human).toEqual({
    cases: { matches: 10, total: 10 }, judgments: { matches: 1, total: 1 }, differences: [],
  });
  expect(report.repeatability.rules.total).toBe(0);
});

test("an incomplete reading costs time and money but earns no score, matches or repeatability credit", async () => {
  const short = answer();
  short.verdicts.pop();
  const replies = [answer(), short, answer()];
  judge.reply = async () => {
    await sleep(15);
    return { answer: replies.shift(), usage };
  };
  const verdicts = ids.map((caseId) => ({ ruleId: "time", caseId, verdict: "allowed" as const }));
  const report = await evaluate(judge, puzzle, rules, 3, { verdicts, pairs: [] });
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
  const verdicts = variants.flatMap(({ id }) => ids.map((caseId) => ({
    ruleId: id, caseId, verdict: "allowed" as const,
  })));
  const report = await evaluate(judge, puzzle, variants, 2, {
    verdicts,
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
  const verdicts = ids.map((caseId) => ({ ruleId: "time", caseId, verdict: "allowed" as const }));
  await expect(evaluate(judge, puzzle, [...rules, { id: "time", rule: "Stand." }], 1)).rejects.toThrow(/rule/i);
  await expect(evaluate(judge, { ...puzzle, cases: [...cases.slice(1), cases[1]] }, rules, 1)).rejects.toThrow(/case/i);
  for (const incomplete of [verdicts.slice(1), [...verdicts, verdicts[0]], [...verdicts.slice(1), verdicts[1]]]) {
    await expect(evaluate(judge, puzzle, rules, 1, { verdicts: incomplete, pairs: [] })).rejects.toThrow(/reference/i);
  }
  expect(judge.sent).toEqual([]);
});
