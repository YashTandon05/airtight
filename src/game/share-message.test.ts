import { expect, test } from "vitest";
import { shareMessage } from "./share-message.ts";

test("a message names the day, shows every score in order and ends with the link", () => {
  expect(shareMessage("Airtight #1 · January 1, 2027", [7, 9, 9], "https://example.com/#result=1")).toBe(`\
Airtight #1 · January 1, 2027
Best score 9/10

🟩🟩🟩🟩🟩🟩🟩⬜⬜⬜ 7
🟩🟩🟩🟩🟩🟩🟩🟩🟩⬜ 9
🟩🟩🟩🟩🟩🟩🟩🟩🟩⬜ 9

https://example.com/#result=1`);
});

test.each([
  [0, "⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜ 0"],
  [10, "🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩 10"],
])("a score of %i still fills ten squares", (score, row) => {
  expect(shareMessage("", [score], "").split("\n")).toContain(row);
});
