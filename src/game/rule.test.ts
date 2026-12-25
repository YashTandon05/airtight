import { expect, test } from "vitest";
import { checkRule } from "./rule.ts";

test.each([
  ["no-bags/no-naps", 4],
  ["atleast 50mins", 4],
  ["desk2", 2],
  ["Don't take Jo’s food.", 4],
])("%s counts as %i words", (rule, words) => {
  expect(checkRule(rule, []).words).toBe(words);
});

test("only whole listed forms are highlighted at their original positions and rejected", () => {
  const forms = ["short", "studying"];
  expect(checkRule("shortbread studies", forms).problem).toBeUndefined();
  const result = checkRule("shortbread, STUDYING/short2 studying.", forms);
  expect(result.banned).toEqual([
    { start: 12, end: 20 },
    { start: 21, end: 26 },
    { start: 28, end: 36 },
  ]);
  expect(result.problem).toBeTruthy();
});

test("a plain-text rule with numeric comparisons can use both limits exactly", () => {
  const rule = "Take < 2 complimentary umbrellas exclusively when > 3 remain available. Replace each umbrella promptly before nightfall.";
  expect(checkRule(rule, [])).toMatchObject({ words: 15, characters: 120, problem: undefined });
  expect(checkRule(rule + " ", []).problem).toBeTruthy();
  expect(checkRule("go ".repeat(16), []).problem).toBeTruthy();
});

test.each(["", "   ", "...", "take\u0000it", "take\u202eit", "tak\u200be", "<script>alert(1)</script>"])(
  "rejects blank rules, hidden controls and markup (%j)",
  (rule) => expect(checkRule(rule, []).problem).toBeTruthy(),
);
