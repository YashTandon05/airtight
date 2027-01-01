import { expect, test } from "vitest";
import { dateline } from "./dateline.ts";

test.each([
  ["2027-01-01", "Airtight #1 · January 1, 2027"],
  ["2027-01-02", "Airtight #2 · January 2, 2027"],
  ["2027-03-15", "Airtight #74 · March 15, 2027"], // The day before had 23 hours.
  ["2027-11-08", "Airtight #312 · November 8, 2027"], // The day before had 25 hours.
  ["2028-03-01", "Airtight #426 · March 1, 2028"], // After a leap day.
])("the game on %s is %s", (day, line) => {
  expect(dateline(day)).toBe(line);
});
