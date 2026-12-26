import { expect, test } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { checkPuzzle, puzzleSchema } from "./puzzle.ts";

function practicePuzzle() {
  return puzzleSchema.parse(practice);
}

test("the public practice puzzle is ready to play", () => {
  expect(checkPuzzle(practicePuzzle())).toEqual([]);
});

test("every fixed rule, including the winning rule, must pass the player's checks", () => {
  const puzzle = practicePuzzle();
  puzzle.winning.rule = "Return the umbrella.";
  puzzle.examples[0].rule = "umbrella ".repeat(16);
  expect(checkPuzzle(puzzle)).toEqual([
    "Winning rule: Replace the highlighted words.",
    "Example a: Use at most 120 characters.",
  ]);
});

test("five targets must be allowed and five banned", () => {
  const puzzle = practicePuzzle();
  puzzle.cases[0].target = "allowed";
  expect(checkPuzzle(puzzle)).toContain("Expected 5 allowed and 5 banned targets, found 6 and 4");
});

test("the winning rule must score 10", () => {
  const puzzle = practicePuzzle();
  puzzle.winning = puzzle.examples[1];
  expect(checkPuzzle(puzzle)).toEqual(["The winning rule scores 7"]);
});

test("a demo example cannot give away a perfect rule", () => {
  const puzzle = practicePuzzle();
  puzzle.examples[0] = { id: "a", ...puzzle.winning };
  expect(checkPuzzle(puzzle)).toEqual(["Example a gives away a perfect rule"]);
});

test("every fixed judgment must be complete", () => {
  const puzzle = practicePuzzle();
  puzzle.winning.judgment = { verdicts: [] };
  puzzle.examples[2].judgment = { verdicts: [] };
  expect(checkPuzzle(puzzle)).toEqual([
    "The winning rule has no score: No verdict for case u01",
    "Example c has no score: No verdict for case u01",
  ]);
});

test("case and example IDs cannot repeat", () => {
  const puzzle = practicePuzzle();
  puzzle.cases[1].id = "u01";
  puzzle.examples[1].id = "a";
  expect(checkPuzzle(puzzle)).toEqual(expect.arrayContaining(["Repeated case ID", "Repeated example ID"]));
});
