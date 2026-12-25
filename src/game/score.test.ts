import { expect, test } from "vitest";
import { scoreAnswer, type SealedCase } from "./score.ts";

// Synthetic cases, so these examples hold whatever the authored puzzles say.
// Odd IDs should be allowed and even IDs banned.
const cases: SealedCase[] = [
  { id: "1", situation: "Situation 1", target: "allowed" },
  { id: "2", situation: "Situation 2", target: "banned" },
  { id: "3", situation: "Situation 3", target: "allowed" },
  { id: "4", situation: "Situation 4", target: "banned" },
  { id: "5", situation: "Situation 5", target: "allowed" },
  { id: "6", situation: "Situation 6", target: "banned" },
  { id: "7", situation: "Situation 7", target: "allowed" },
  { id: "8", situation: "Situation 8", target: "banned" },
  { id: "9", situation: "Situation 9", target: "allowed" },
  { id: "10", situation: "Situation 10", target: "banned" },
];

function answerBanning(...bannedIds: string[]) {
  return {
    verdicts: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((caseId) => ({
      caseId,
      verdict: bannedIds.includes(caseId) ? "banned" : "allowed",
      reason: `Reason ${caseId}`,
    })),
  };
}

test("two actions allowed in error and one banned in error score 7 with one reason each way", () => {
  expect(scoreAnswer(cases, answerBanning("2", "4", "6", "7"))).toEqual({
    status: "scored",
    score: 7,
    allowedInError: { situation: "Situation 8", reason: "Reason 8" },
    bannedInError: { situation: "Situation 7", reason: "Reason 7" },
  });
});

test("a missing verdict cannot produce a score", () => {
  const answer = answerBanning("2");
  answer.verdicts.pop();
  expect(scoreAnswer(cases, answer)).toEqual({ status: "rejected", problem: "No verdict for case 10" });
});

test("a repeated case ID cannot produce a score, even when every case has a verdict", () => {
  const answer = answerBanning("2");
  answer.verdicts.push({ caseId: "3", verdict: "allowed", reason: "Again" });
  expect(scoreAnswer(cases, answer)).toEqual({ status: "rejected", problem: "Repeated verdict for case 3" });
});

test("a verdict for an unknown case cannot produce a score", () => {
  const answer = answerBanning("2");
  answer.verdicts.push({ caseId: "11", verdict: "allowed", reason: "Which case?" });
  expect(scoreAnswer(cases, answer)).toEqual({ status: "rejected", problem: "Verdict for unknown case 11" });
});

test.each([
  ["a verdict other than allowed or banned", { caseId: "3", verdict: "unclear", reason: "Hard to say" }],
  ["two verdicts for one case", { caseId: "3", verdict: ["allowed", "banned"], reason: "Both" }],
  ["a missing reason", { caseId: "3", verdict: "allowed" }],
  ["a blank reason", { caseId: "3", verdict: "allowed", reason: "  " }],
])("%s cannot produce a score", (_, invalid) => {
  const { verdicts } = answerBanning("2");
  const answer = { verdicts: verdicts.map((v) => (v.caseId === "3" ? invalid : v)) };
  expect(scoreAnswer(cases, answer)).toMatchObject({ status: "rejected" });
});

test.each([null, "allowed", {}, { verdicts: "allowed" }])("%j is not an answer", (answer) => {
  expect(scoreAnswer(cases, answer)).toMatchObject({ status: "rejected" });
});

test("reordering the verdicts preserves the result", () => {
  const answer = answerBanning("2", "4", "6", "7", "9");
  const reversed = { verdicts: answer.verdicts.toReversed() };
  expect(scoreAnswer(cases, reversed)).toEqual({
    status: "scored",
    score: 6,
    allowedInError: { situation: "Situation 8", reason: "Reason 8" },
    bannedInError: { situation: "Situation 7", reason: "Reason 7" },
  });
});

test("allowing everything scores 5 and shows only one action the rule let through", () => {
  expect(scoreAnswer(cases, answerBanning())).toEqual({
    status: "scored",
    score: 5,
    allowedInError: { situation: "Situation 2", reason: "Reason 2" },
  });
});

test("banning everything scores 5 and shows only one action the rule blocked", () => {
  expect(scoreAnswer(cases, answerBanning("1", "2", "3", "4", "5", "6", "7", "8", "9", "10"))).toEqual({
    status: "scored",
    score: 5,
    bannedInError: { situation: "Situation 1", reason: "Reason 1" },
  });
});

test("matching every target scores 10 with no misses", () => {
  expect(scoreAnswer(cases, answerBanning("2", "4", "6", "8", "10"))).toEqual({ status: "scored", score: 10 });
});
