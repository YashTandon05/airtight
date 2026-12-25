import { expect, test } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../game/puzzle.ts";
import { checkReadings, readingsSchema, ruleSetSchema, winningMismatches } from "./readings.ts";

const puzzle = puzzleSchema.parse(practice);
const ruleIds = ["r01", "r02", "r03", "r04", "r05", "r06", "r07", "r08", "r09", "r10"];
const caseIds = ["u01", "u02", "u03", "u04", "u05", "u06", "u07", "u08", "u09", "u10"];

function ruleSet() {
  return ruleSetSchema.parse({
    puzzleId: "practice-umbrellas",
    rules: ruleIds.map((id) => ({ id, rule: id === "r10" ? puzzle.winning.rule : `Rule ${id}`, covers: "Made up" })),
    pairs: [["r03", "r08"]],
  });
}

function completeReadings() {
  return readingsSchema.parse({
    puzzleId: "practice-umbrellas",
    reader: "reader-1",
    stage: "development",
    seenBefore: "Nothing",
    verdicts: ruleIds.flatMap((ruleId) => caseIds.map((caseId) => ({ ruleId, caseId, verdict: "allowed" }))),
    pairs: [{ ruleIds: ["r03", "r08"], sameMeaning: true }],
  });
}

test("one hundred distinct decisions and an answer for each pair are complete", () => {
  expect(checkReadings(puzzle, ruleSet(), completeReadings())).toEqual([]);
});

test("a missing decision is reported by ID and never filled in", () => {
  const readings = completeReadings();
  readings.verdicts = readings.verdicts.filter(({ ruleId, caseId }) => !(ruleId === "r03" && (caseId === "u02" || caseId === "u09")));
  expect(checkReadings(puzzle, ruleSet(), readings)).toEqual(["r03 has no reading for u02, u09"]);
});

test("a second verdict for the same rule and case is not a distinct decision", () => {
  const readings = completeReadings();
  readings.verdicts.push({ ruleId: "r03", caseId: "u02", verdict: "banned" });
  expect(checkReadings(puzzle, ruleSet(), readings)).toEqual(["r03 has more than one reading for u02"]);
});

test("a verdict for an unknown rule or case is reported", () => {
  const readings = completeReadings();
  readings.verdicts.push({ ruleId: "r11", caseId: "u02", verdict: "banned" }, { ruleId: "r01", caseId: "u11", verdict: "banned" });
  expect(checkReadings(puzzle, ruleSet(), readings)).toEqual(["Reading for unknown r11, u02", "Reading for unknown r01, u11"]);
});

test("each possible paraphrase needs a decision about its meaning", () => {
  const readings = completeReadings();
  readings.pairs = [];
  expect(checkReadings(puzzle, ruleSet(), readings)).toEqual(["No decision on whether r03 and r08 mean the same"]);
});

test("a rule set has ten different rules, including the winning rule", () => {
  const rules = ruleSet();
  rules.rules[9].rule = "Rule r01";
  expect(checkReadings(puzzle, rules, completeReadings())).toEqual(["Expected 10 different rules, found 9", "The winning rule is not among the rules"]);
});

test("a repeated rule ID cannot stand in for a tenth rule", () => {
  const rules = ruleSet();
  rules.rules[1].id = "r01";
  const readings = completeReadings();
  readings.verdicts = readings.verdicts.filter(({ ruleId }) => ruleId !== "r02");
  expect(checkReadings(puzzle, rules, readings)).toEqual(["Expected 10 different rules, found 9"]);
});

test("every rule must fit the puzzle's word, character and banned-word limits", () => {
  const rules = ruleSet();
  rules.rules[2].rule = "Return umbrellas tomorrow.";
  expect(checkReadings(puzzle, rules, completeReadings())).toEqual(["r03 breaks the puzzle limits: Replace the highlighted words."]);
});

test("readings for another puzzle are refused", () => {
  const readings = completeReadings();
  readings.puzzleId = "office-fridge";
  expect(checkReadings(puzzle, ruleSet(), readings)).toEqual(["The puzzle, rules and readings don't belong together"]);
});

test("the winning rule is confirmed only where the reader's verdict matches the target", () => {
  const readings = completeReadings();
  // The practice targets ban u01, u04, u06, u08 and u10.
  for (const reading of readings.verdicts) {
    if (reading.ruleId === "r10" && ["u01", "u04", "u06", "u08", "u10"].includes(reading.caseId)) reading.verdict = "banned";
  }
  expect(winningMismatches(puzzle, ruleSet(), readings)).toEqual([]);
  readings.verdicts.find(({ ruleId, caseId }) => ruleId === "r10" && caseId === "u04")!.verdict = "allowed";
  expect(winningMismatches(puzzle, ruleSet(), readings)).toEqual(["u04"]);
});
