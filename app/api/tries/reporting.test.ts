import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { holdQueries } from "../../../tests/hold-queries.ts";
import { play, submit } from "../../../tests/play.ts";
import { openReview } from "../../../tests/review.ts";

const [five, seven, nine] = practice.examples.map(({ rule }) => rule);
// The 7/10 rule also gets Leo wrong, but a player who is still revising sees only Mia and Ana.
const mia = "Mia takes an umbrella and keeps it at home for good.";
const ana = "Ana takes two umbrellas, one for Ana and one to hold over a friend. Ana brings both back the next morning.";
const leo = "Leo takes one umbrella and brings it back three months later.";
const ben = "Ben takes one umbrella in the rain and brings it back the next morning.";

beforeEach(async () => void await transaction((db) => db.query("truncate reports, puzzles cascade")));
afterEach(() => void vi.useRealTimers());

test("I disagree sends a reviewer that rule and the case in question", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);

  const reply = await play(gameId, guest, { disagree: 1, situation: mia });
  expect(reply.status).toBe(200);
  expect(await reply.json()).toEqual({ reported: true });

  const { waiting } = await (await openReview()).reports();
  expect(waiting).toEqual([{
    id: expect.any(String),
    setting: "A café keeps six spare umbrellas by the door. Anyone caught in the rain can use one.",
    rule: "Take only one umbrella. Never give or sell it to anyone.",
    situation: "Mia takes an umbrella and keeps it at home for good.",
  }]);
});

test("a report keeps one verdict and nothing about who sent it or their other tries", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const guest = randomUUID();
  const { gameId } = await openGame();
  for (const rule of [five, seven, nine]) await submit(gameId, rule, guest);
  await play(gameId, guest, { disagree: 2, situation: mia });

  // No page would show a guest ID that was stored by mistake, so this looks at the whole row.
  const { rows } = await transaction((db) => db.query("select to_jsonb(reports) as report from reports"));
  expect(rows).toEqual([{ report: {
    id: expect.any(String),
    day: "2026-07-05",
    puzzle_id: practice.id,
    judge_version: "fixed-v1",
    setting: "A café keeps six spare umbrellas by the door. Anyone caught in the rain can use one.",
    rule: "Take only one umbrella. Never give or sell it to anyone.",
    case_id: "u01",
    situation: "Mia takes an umbrella and keeps it at home for good.",
    verdict: "allowed",
    reason: "Mia takes only one and never gives or sells it. The rule doesn't say to bring it back.",
    reference: null,
  } }]);
});

test("only a verdict the player has seen can be reported, and every refusal is the same", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  await submit(gameId, nine, guest);

  const unseen: [string, string, object][] = [
    ["a miss the page didn't mention", guest, { disagree: 1, situation: leo }],
    ["a verdict that matched", guest, { disagree: 1, situation: ben }],
    ["a case seen on another try", guest, { disagree: 2, situation: mia }],
    ["a try they haven't had", guest, { disagree: 3, situation: ana }],
    ["a case that doesn't exist", guest, { disagree: 1, situation: "Mia eats a sandwich." }],
    ["another guest's try", randomUUID(), { disagree: 1, situation: mia }],
  ];
  const replies = [];
  for (const [what, who, action] of unseen) {
    const reply = await play(gameId, who, action);
    replies.push({ what, status: reply.status, body: await reply.json() });
  }
  const body = { error: "You can only report a verdict you've seen on one of your tries." };
  expect(replies).toEqual(unseen.map(([what]) => ({ what, status: 409, body })));
  expect((await (await openReview()).reports()).waiting).toEqual([]);
});

test("after finishing, all ten verdicts on the best rule can be reported, even those that earned a point", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  for (const rule of [five, nine, seven]) await submit(gameId, rule, guest);

  const report = async (number: number, situation: string) =>
    (await play(gameId, guest, { disagree: number, situation })).status;
  for (const { situation } of practice.cases) expect(await report(2, situation), situation).toBe(200); // Nine of them match the goal.
  expect(await report(3, mia)).toBe(200); // The last try keeps the two misses it would have shown.
  expect(await report(3, leo)).toBe(409); // Leo is no secret now, but how the last rule was read on him is.

  const { waiting } = await (await openReview()).reports();
  const kept = waiting.map(({ rule, situation }: { rule: string; situation: string }) => ({ rule, situation }));
  expect(kept).toHaveLength(11);
  expect(kept).toEqual(expect.arrayContaining([
    ...practice.cases.map(({ situation }) => ({ rule: nine, situation })), { rule: seven, situation: mia },
  ]));
});

test("reporting a verdict again, even from two tabs at once, keeps one report", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);

  const report = (situation: string) => play(gameId, guest, { disagree: 1, situation });
  const replies = [...await Promise.all([report(mia), report(mia)]), await report(mia)];
  expect(await Promise.all(replies.map(async (reply) => [reply.status, await reply.json()])))
    .toEqual(Array(3).fill([200, { reported: true }]));

  await report(ana); // The other miss on the same try is a separate report.
  const { waiting } = await (await openReview()).reports();
  expect(waiting.map(({ situation }: { situation: string }) => situation).sort()).toEqual([ana, mia]);
});

test("an old tab can't bring back a report that a reviewer deleted", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  const report = async () => (await play(gameId, guest, { disagree: 1, situation: mia })).status;
  expect(await report()).toBe(200);

  const { reports, send } = await openReview();
  await send(`/reports/${(await reports()).waiting[0].id}`, "DELETE");
  expect(await report()).toBe(200);
  expect(await reports()).toEqual({ waiting: [], reviewed: [] });
  expect((await openGame(guest)).progress.history[0].reported).toEqual([mia]);
});

test("guests who question the same verdict on the same wording leave one report, even if it's already reviewed", async () => {
  const guests = [randomUUID(), randomUUID(), randomUUID()];
  const { gameId } = await openGame();
  for (const guest of guests) await submit(gameId, seven, guest);
  const report = async (guest: string) => (await play(gameId, guest, { disagree: 1, situation: mia })).status;

  expect(await Promise.all([report(guests[0]), report(guests[1])])).toEqual([200, 200]);
  const { reports, answer } = await openReview();
  const { waiting } = await reports();
  expect(waiting).toHaveLength(1);
  await answer(waiting[0].id, "banned");
  expect(await report(guests[2])).toBe(200);
  expect(await reports()).toMatchObject({ waiting: [], reviewed: [{ id: waiting[0].id, reference: "banned" }] });
  for (const guest of guests) expect((await openGame(guest)).progress.history[0].reported).toEqual([mia]);
});

test("a refreshed page still shows what the player reported, before and after finishing", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  await submit(gameId, nine, guest);
  const reported = async () => (await openGame(guest)).progress.history.map((entry) => entry.reported);
  expect(await reported()).toEqual([undefined, undefined]);

  await play(gameId, guest, { disagree: 1, situation: mia });
  expect(await reported()).toEqual([[mia], undefined]);

  await play(gameId, guest, { confirmGiveUp: true });
  await play(gameId, guest, { disagree: 2, situation: ben });
  expect(await reported()).toEqual([[mia], [ben]]);
});

test("yesterday's verdict can still be reported after midnight, and today's game doesn't change", async () => {
  vi.setSystemTime(new Date("2026-07-06T06:59:50Z")); // 11:59:50 p.m. Pacific time
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);

  vi.setSystemTime(new Date("2026-07-06T07:00:10Z"));
  const reply = await play(gameId, guest, { disagree: 1, situation: mia });
  expect(reply.status).toBe(200);
  expect(await reply.json()).toEqual({ reported: true });
  expect((await play(gameId, guest, { disagree: 1, situation: leo })).status).toBe(409);

  const { rows } = await transaction((db) => db.query("select day::text, situation from reports"));
  expect(rows).toEqual([{ day: "2026-07-05", situation: mia }]);
  expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
});

test("a report outlives the game it came from and can still be reviewed", async () => {
  vi.setSystemTime(new Date("2026-07-06T06:59:59Z"));
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  await submit(gameId, nine, guest);
  await play(gameId, guest, { confirmGiveUp: true });
  expect((await play(gameId, guest, { share: 2 })).status).toBe(200);

  vi.setSystemTime(new Date("2026-07-06T07:59:59Z"));
  const today = await openGame(guest);
  expect((await play(gameId, guest, { disagree: 1, situation: mia })).status).toBe(200);
  vi.setSystemTime(new Date("2026-07-06T08:00:00Z"));
  expect((await openGame(guest)).gameId).toBe(today.gameId);
  expect((await transaction((db) => db.query("select * from judgments"))).rows).toEqual([]);
  const { reports, answer } = await openReview();
  const { waiting } = await reports();
  expect(waiting).toMatchObject([{ rule: seven, situation: mia }]);
  await answer(waiting[0].id, "banned");
  expect((await reports()).reviewed).toMatchObject([{ rule: seven, situation: mia, verdict: "allowed", judgeError: true }]);

  const late = await play(gameId, guest, { disagree: 1, situation: ana });
  expect([late.status, await late.json()]).toEqual([409, { error: "This game has ended. Refresh for today's puzzle." }]);
});

// Only a separate Postgres server can hold the cleanup open while a report waits for it.
test.runIf(process.env.TEST_DATABASE_URL)("a report that arrives during the daily cleanup never claims to be kept when it isn't", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  const cleanup = await holdQueries("delete from scored_tries");
  const late = play(gameId, guest, { disagree: 1, situation: mia });
  await cleanup.waitFor(1);
  await cleanup.release();
  expect((await late).status).toBe(409);
  expect((await (await openReview()).reports()).waiting).toEqual([]);
});

test.runIf(process.env.TEST_DATABASE_URL).each(["scored_tries", "surrenders", "shared_results"])(
  "a delayed write to %s cannot unlock unseen verdicts or create a link after midnight",
  async (table) => {
    vi.setSystemTime(new Date("2026-07-06T06:59:59Z"));
    const { gameId } = await openGame();
    const guest = randomUUID();
    await submit(gameId, seven, guest);
    await submit(gameId, nine, guest);
    if (table === "shared_results") await play(gameId, guest, { confirmGiveUp: true });
    // SHARE permits the earlier reads and holds only the write.
    const gate = await holdQueries(`lock table ${table} in share mode`);
    const request = table === "scored_tries" ? submit(gameId, five, guest)
      : play(gameId, guest, table === "surrenders" ? { confirmGiveUp: true } : { share: "scores" });
    await gate.waitFor(1);
    vi.setSystemTime(new Date("2026-07-06T07:00:02Z"));
    await gate.release();
    const reply = await request;
    if (table === "scored_tries") expect(await reply.json()).toEqual({ lateScore: 5 });
    else expect(reply.status).toBe(409);
    expect((await gate.client.query("select 1 from shared_results")).rowCount).toBe(0);
    if (table !== "shared_results") {
      expect((await play(gameId, guest, { disagree: 2, situation: ben })).status).toBe(409);
      expect((await play(gameId, guest, { disagree: 2, situation: ana })).status).toBe(200);
    }
  },
);

test("a confirmed judge error changes no score, shared result or friend's try", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, nine, guest);
  await play(gameId, guest, { confirmGiveUp: true });
  const { resultId } = await (await play(gameId, guest, { share: "scores" })).json();
  const { progress } = await openGame(guest);
  expect(progress.history).toMatchObject([{ score: 9, bannedInError: { situation: ana } }]);

  await play(gameId, guest, { disagree: 1, situation: ana });
  const { reports, answer } = await openReview();
  await answer((await reports()).waiting[0].id, "allowed");
  expect((await reports()).reviewed).toMatchObject([{ verdict: "banned", judgeError: true }]);

  expect((await openGame(guest)).progress).toEqual({ ...progress, history: [{ ...progress.history[0], reported: [ana] }] });
  const friend = randomUUID();
  expect(await (await play(gameId, friend, { viewResult: resultId })).json()).toEqual({ scores: [9], includesRule: false });
  expect((await (await submit(gameId, nine, friend)).json()).history).toMatchObject([{ score: 9 }]);
});

test("a report that can't be saved leaves no wording in the error and can be sent again", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, seven, guest);
  await transaction((db) => db.query("alter table reports add constraint broken check (rule = '')"));
  let error: unknown;
  try {
    await play(gameId, guest, { disagree: 1, situation: mia });
  } catch (thrown) {
    error = thrown;
  } finally {
    await transaction((db) => db.query("alter table reports drop constraint broken"));
  }
  const logged = inspect(error, { depth: Infinity, showHidden: true });
  expect(logged).toContain('violates check constraint "broken"');
  for (const wording of [seven, mia, "Mia takes only one"]) expect(logged).not.toContain(wording);

  expect((await openGame(guest)).progress.history[0].reported).toBeUndefined();
  expect((await play(gameId, guest, { disagree: 1, situation: mia })).status).toBe(200);
  expect((await (await openReview()).reports()).waiting).toMatchObject([{ rule: seven, situation: mia }]);
});
