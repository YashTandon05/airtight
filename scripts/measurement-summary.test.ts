import { expect, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import type { MeasuredDay } from "../src/server/measurements.ts";
import { measurementSummary } from "./measurement-summary.ts";

const quiet: MeasuredDay = {
  day: "2027-01-04", open: false, rehearsal: false, judge_version: "gpt-6.2-sol-v1", puzzle_id: practice.id,
  players: 0, returning_players: 0, players_with_a_miss: 0, players_who_revised: 0, finishes: 0, perfect_scores: 0,
  submissions: 0, failed_submissions: 0, budget_refusals: 0, network_refusals: 0, turned_away: 0,
  tries: 0, revisions: 0, fresh_tries: 0, waited_tries: 0, retried_tries: 0,
  fresh_feedback_ms: [], waited_feedback_ms: [], reused_feedback_ms: [], retried_feedback_ms: [],
  links: 0, copied_links: 0, arrivals: 0, resulting_games: 0,
  judgments: 0, unused_readings: 0, timed_judgments: 0, reading_ms: 0,
  cost: { calls: 0, charged: 0, unconfirmed: 0, held: 0 },
};
const monday: MeasuredDay = {
  ...quiet,
  players: 5, players_with_a_miss: 4, players_who_revised: 3, finishes: 3, perfect_scores: 1,
  submissions: 12, failed_submissions: 1, tries: 10, revisions: 4, fresh_tries: 6, waited_tries: 1, retried_tries: 1,
  fresh_feedback_ms: [5200, 6100, 6500, 6800, 7100, 9000], waited_feedback_ms: [3000], reused_feedback_ms: [90, 120],
  retried_feedback_ms: [95_000],
  links: 2, copied_links: 2, arrivals: 2, resulting_games: 1,
  judgments: 7, unused_readings: 1,
  cost: { calls: 8, charged: 61_600, unconfirmed: 1, held: 33_000 },
};
const tuesday: MeasuredDay = {
  ...quiet, day: "2027-01-05",
  players: 3, returning_players: 2, players_with_a_miss: 3, players_who_revised: 2, finishes: 2, perfect_scores: 1,
  submissions: 7, budget_refusals: 1, turned_away: 3, tries: 6, revisions: 2, fresh_tries: 4,
  fresh_feedback_ms: [5000, 5900, 6600], reused_feedback_ms: [70, 200],
  links: 1, arrivals: 1, resulting_games: 1,
  judgments: 4,
  cost: { calls: 4, charged: 35_200, unconfirmed: 0, held: 0 },
};

test("two days of real play add up, with the size of every group", () => {
  expect(measurementSummary({ days: [monday, tuesday], unmeasured: [] })).toBe(`\
Real players from 2027-01-04 to 2027-01-05 (2 days), judged by gpt-6.2-sol-v1
  Players            8, counting each guest once a day. 2 had scored on an earlier day.
  Revisions          6, by 5 of the 7 players with a miss
  Finishes           5 of 8 players, 2 with a perfect score
  Shared results     3 links created, 2 copied
  Resulting games    2, from 3 guests who opened a link before playing
  Submissions        19, of which 16 scored
  Failed submissions 1. A retry may have scored.
  Cap refusals       1 submission for the budget, 0 for the network limit
                     3 other guests found the budget spent
  Tries              16. 10 had a fresh judgment, 1 waited for one being read, 4 reused one and 1 took a retry.
  Time to feedback   fresh    p50 6500 ms, p95 9000 ms (9 of 10 timed)
                     waited   p50 3000 ms, p95 3000 ms (1 of 1 timed)
                     reused   p50 90 ms, p95 200 ms (4 of 4 timed)
                     retried  p50 95000 ms, p95 95000 ms (1 of 1 timed)
  Paid calls         12, for 11 judgments and 1 reading that gave none
  Cost               $0.096800 settled and up to $0.033000 for 1 unconfirmed call
  Per finished game  $0.019360 to $0.025960`);
});

const headings = (summary: string) => summary.split("\n").filter((line) => /^\S/.test(line));

test("rehearsals, another judge and a day that can still change are never added to the players' numbers", () => {
  const summary = measurementSummary({
    days: [
      { ...monday, day: "2027-01-02", rehearsal: true, judge_version: "fixed-v1" },
      { ...monday, day: "2027-01-03", rehearsal: true },
      monday,
      { ...tuesday, open: true },
    ],
    unmeasured: [],
  });
  expect(headings(summary)).toEqual([
    "Real players on 2027-01-04, judged by gpt-6.2-sol-v1",
    "Real players on 2027-01-05, judged by gpt-6.2-sol-v1. The counts can still change.",
    "Rehearsal on 2027-01-02, judged by fixed-v1",
    "Rehearsal on 2027-01-03, judged by gpt-6.2-sol-v1",
  ]);
  expect(summary.match(/Finishes .+/g)).toEqual([
    "Finishes           3 of 5 players, 1 with a perfect score",
    "Finishes           2 of 3 players, 1 with a perfect score",
    "Finishes           3 of 5 players, 1 with a perfect score",
    "Finishes           3 of 5 players, 1 with a perfect score",
  ]);
});

const rows = (day: Partial<MeasuredDay>) =>
  Object.fromEntries(measurementSummary({ days: [{ ...quiet, ...day }], unmeasured: [] }).split("\n").slice(1)
    .map((line) => [line.slice(2, 20).trim(), line.slice(21)]));

test("a day without a finish has no cost per game, and nothing is timed until a page says so", () => {
  const cost = { calls: 1, charged: 8800, unconfirmed: 0, held: 0 };
  expect(rows({ players: 1, submissions: 1, tries: 1, fresh_tries: 1, judgments: 1, cost })).toMatchObject({
    "Revisions": "0, by 0 of the 0 players with a miss",
    "Tries": "1. 1 had a fresh judgment, 0 waited for one being read, 0 reused one and 0 took a retry.",
    "Time to feedback": "fresh    0 of 1 timed",
    "Cost": "$0.008800 settled",
    "Per finished game": "unknown until someone finishes",
  });
  expect(rows({ submissions: 2, budget_refusals: 2 })).toMatchObject({
    "Submissions": "2, of which 0 scored", "Cap refusals": "2 submissions for the budget, 0 for the network limit",
    "Time to feedback": "no score to time", "Paid calls": "0, for 0 judgments and 0 readings that gave none",
  });
  const nobody = (day: Partial<MeasuredDay>) => measurementSummary({ days: [{ ...quiet, ...day }], unmeasured: [] }).split("\n").slice(1);
  expect(nobody({})).toEqual(["  Nobody submitted a rule."]);
  expect(nobody({ turned_away: 1 })).toEqual(["  Nobody submitted a rule. 1 guest found the budget spent."]);
});

test("the ledger's calls have to match what the game recorded, and fixed readings have none", () => {
  const played = { players: 1, submissions: 3, tries: 2, fresh_tries: 2, finishes: 1, judgments: 2 };
  const cost = { calls: 4, charged: 26_400, unconfirmed: 1, held: 33_000 };
  expect(rows({ ...played, unused_readings: 1, cost })["Paid calls"]).toBe(
    "4, but the game recorded 2 judgments and 1 reading that gave none",
  );
  expect(rows(played)["Paid calls"]).toBe("0, but the game recorded 2 judgments and 0 readings that gave none");
  expect(rows({ ...played, judge_version: "fixed-v1" })["Paid calls"]).toBe("0. Fixed readings are free.");
});

test("money spent on a day without measurements is listed, and an empty database says so", () => {
  expect(measurementSummary({ days: [], unmeasured: [] })).toBe("Nothing has been measured yet.");
  const summary = measurementSummary({
    days: [monday],
    unmeasured: [
      { day: "2026-12-30", calls: 1, charged: 8800, unconfirmed: 0, held: 0 },
      { day: "2026-12-31", calls: 1, charged: 0, unconfirmed: 1, held: 33_000 },
    ],
  });
  expect(headings(summary).slice(1)).toEqual([
    "Play on 2026-12-30 wasn't measured. The ledger has $0.008800 settled.",
    "Play on 2026-12-31 wasn't measured. The ledger has $0.000000 settled and up to $0.033000 for 1 unconfirmed call.",
  ]);
});
