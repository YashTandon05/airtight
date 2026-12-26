import { randomUUID } from "node:crypto";
import { request } from "node:http";
import { inspect } from "node:util";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { play, submit } from "../../tests/play.ts";
import { openReview } from "../../tests/review.ts";
import { openGame } from "../server/game.ts";
import { transaction } from "../server/postgres.ts";
import { reviewedReports } from "./reports.ts";

const [, seven] = practice.examples.map(({ rule }) => rule);
// The fixed judge lets Mia keep an umbrella for good and stops Ana from taking a second one.
const mia = "Mia takes an umbrella and keeps it at home for good.";
const ana = "Ana takes two umbrellas, one for Ana and one to hold over a friend. Ana brings both back the next morning.";

beforeEach(async () => void await transaction((db) => db.query("truncate reports, puzzles cascade")));
afterEach(() => void vi.restoreAllMocks());

/** Has one guest report the 7/10 rule for each situation. */
async function report(...situations: string[]) {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  for (const situation of situations) await play(gameId, guest, { disagree: 1, situation });
}

test("a reviewer answers before seeing the judge's verdict, then learns whether it was an error", async () => {
  await report(mia, ana);
  const { reports, answer } = await openReview();
  const { waiting } = await reports();
  expect(waiting.map((report: object) => Object.keys(report).toSorted())).toEqual(Array(2).fill(["id", "rule", "setting", "situation"]));
  for (const { id } of waiting) expect((await answer(id, "banned")).status).toBe(204);

  const after = await reports();
  expect(after.waiting).toEqual([]);
  const judged = after.reviewed.map(({ situation, reference, verdict, reason, judgeError }: Record<string, unknown>) =>
    ({ situation, reference, verdict, reason, judgeError }));
  expect(judged).toHaveLength(2);
  expect(judged).toEqual(expect.arrayContaining([
    {
      situation: mia, reference: "banned", verdict: "allowed", judgeError: true,
      reason: "Mia takes only one and never gives or sells it. The rule doesn't say to bring it back.",
    },
    { situation: ana, reference: "banned", verdict: "banned", judgeError: false, reason: expect.any(String) },
  ]));
});

test("a reviewer can change their answer", async () => {
  await report(mia);
  const { reports, answer } = await openReview();
  const { waiting: [{ id }] } = await reports();
  await answer(id, "banned");
  await answer(id, "allowed");
  expect((await reports()).reviewed).toMatchObject([{ id, reference: "allowed", judgeError: false }]);
});

test("a reviewer who is no longer sure can take their answer back", async () => {
  await report(mia);
  const { reports, answer } = await openReview();
  const { waiting: [before] } = await reports();
  await answer(before.id, "banned");
  expect((await answer(before.id, null)).status).toBe(204);
  expect(await reports()).toEqual({ waiting: [before], reviewed: [] });
  expect(await reviewedReports()).toEqual([]);
});

test("later evaluation gets only the reports someone has reviewed", async () => {
  await report(mia, ana);
  const { reports, answer } = await openReview();
  expect(await reviewedReports()).toEqual([]);

  const { waiting } = await reports();
  await answer(waiting.find(({ situation }: { situation: string }) => situation === mia).id, "banned");
  expect(await reviewedReports()).toEqual([{
    id: expect.any(String),
    puzzleId: practice.id,
    judgeVersion: "fixed-v1",
    setting: "A café keeps six spare umbrellas by the door. Anyone caught in the rain can use one.",
    rule: "Take only one umbrella. Never give or sell it to anyone.",
    caseId: "u01",
    situation: mia,
    verdict: "allowed",
    reason: "Mia takes only one and never gives or sells it. The rule doesn't say to bring it back.",
    reference: "banned",
    judgeError: true,
  }]);
});

test.each([
  ["nothing", ""], ["no answer", "{}"], ["an unknown answer", '{"reference":"unsure"}'], ["broken JSON", '{"reference":'],
])("a review with %s is refused and the earlier one stays", async (_what, body) => {
  await report(mia);
  const { reports, answer, send } = await openReview();
  const { waiting: [{ id }] } = await reports();
  await answer(id, "banned");
  expect((await send(`/reports/${id}`, "PUT", body)).status).toBe(400);
  expect((await reports()).reviewed).toMatchObject([{ id, reference: "banned" }]);
});

test("a report that doesn't exist can't be reviewed", async () => {
  const { answer } = await openReview();
  expect((await answer(randomUUID(), "banned")).status).toBe(404);
  expect((await answer("not-an-id", "banned")).status).toBe(404);
});

test("Delete removes a report for good, reviewed or not", async () => {
  await report(mia, ana);
  const { reports, answer, send } = await openReview();
  const { waiting: [first, second] } = await reports();
  await answer(first.id, "banned");
  for (const { id } of [first, second]) expect((await send(`/reports/${id}`, "DELETE")).status).toBe(204);
  expect(await reports()).toEqual({ waiting: [], reviewed: [] });
  expect((await send(`/reports/${first.id}`, "DELETE")).status).toBe(404);
  expect((await transaction((db) => db.query("select * from reports"))).rows).toEqual([]);
});

test("a database failure answers the page without printing a report, and the page keeps working", async () => {
  await report(mia);
  const { reports, answer } = await openReview();
  const { waiting: [{ id }] } = await reports();
  const printed: unknown[][] = [];
  for (const method of ["log", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void printed.push(args));
  }
  await transaction((db) => db.query("alter table reports add constraint broken check (reference is null)"));
  try {
    expect((await answer(id, "banned")).status).toBe(500);
  } finally {
    await transaction((db) => db.query("alter table reports drop constraint broken"));
  }
  const output = inspect(printed, { depth: Infinity });
  expect(output).toContain("reports");
  for (const wording of [seven, mia, "Mia takes only one"]) expect(output).not.toContain(wording);
  expect((await answer(id, "banned")).status).toBe(204);
});

test("a website that points its own address at this computer can't read or change reports", async () => {
  await report(mia);
  const { origin, reports } = await openReview();
  const { waiting: [{ id }] } = await reports();
  const visit = (method: string, path: string, host: string) => new Promise((resolve, reject) => {
    request(origin + path, { method, headers: { host } }, (response) => {
      response.resume().on("end", () => resolve(response.statusCode));
    }).on("error", reject).end();
  });
  const { port } = new URL(origin);
  expect(await visit("GET", "/reports", `rebound.example:${port}`)).toBe(403);
  expect(await visit("DELETE", `/reports/${id}`, `rebound.example:${port}`)).toBe(403);
  expect(await visit("GET", "/reports", `localhost:${port}`)).toBe(200);
  expect((await reports()).waiting).toHaveLength(1);
});

test("the reviewer's browser is told to keep no copy of a report", async () => {
  expect((await (await openReview()).send("/reports")).headers.get("cache-control")).toBe("no-store");
});

test("the review page is HTML and gives the same reading guide as the reading page", async () => {
  const home = await (await openReview()).send("/");
  expect(home.headers.get("content-type")).toBe("text/html; charset=utf-8");
  const html = await home.text();
  expect(html).toContain("Go by its words, not what you think its writer was after.");
  expect(html).not.toContain("include");
});
