import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { pick, play, submit } from "../../../tests/play.ts";
import { openPaidGame, runOut, simulateJudge, usage } from "../../../tests/simulated-judge.ts";

const [, seven, nine] = practice.examples.map(({ rule }) => rule);

test("a friend gets the finished scores in order from an opaque link", async () => {
  const alex = randomUUID();
  const { gameId } = await openGame();
  for (const rule of [seven, nine, nine]) await submit(gameId, rule, alex);

  const link = await play(gameId, alex, { share: "scores" });
  expect(link.status).toBe(200);
  const { resultId } = await link.json();
  expect(resultId).toMatch(/^[a-f0-9-]{36}$/);
  expect([alex, gameId]).not.toContain(resultId);

  const reply = await play(gameId, randomUUID(), { viewResult: resultId });
  expect(reply.headers.get("cache-control")).toContain("no-store");
  expect(await reply.json()).toEqual({ scores: [7, 9, 9], includesRule: false });
});

test("only a guest who finished can share, even if another guest already finished", async () => {
  const { gameId } = await openGame();
  await submit(gameId, practice.winning.rule);
  const guest = randomUUID();
  const share = () => play(gameId, guest, { share: "scores" });
  expect((await share()).status).toBe(409);
  await submit(gameId, seven, guest);
  expect((await share()).status).toBe(409);
  await play(gameId, guest, { confirmGiveUp: true });
  expect((await share()).status).toBe(200);
});

test("each link reveals just the chosen tied rule, only after the friend finishes", async () => {
  const judge = await simulateJudge();
  const { gameId } = await openPaidGame();
  const alex = randomUUID();
  const bea = randomUUID();
  const second = "Take one umbrella and bring it back by tomorrow evening.";
  const third = "Take one umbrella. Bring it back the next evening.";
  const fixed = judge.reply;
  judge.reply = (rule) => rule === second || rule === third
    ? { answer: practice.examples[2].judgment, usage }
    : fixed(rule);
  for (const rule of [seven, second, third]) expect((await submit(gameId, rule, alex)).status).toBe(200);

  const results = [];
  for (const share of ["scores", 2, 3]) {
    const link = await play(gameId, alex, { share });
    expect(link.status).toBe(200);
    const { resultId } = await link.json();
    results.push(async () => (await play(gameId, bea, { viewResult: resultId })).json());
  }
  await submit(gameId, seven, bea);
  const scores = [7, 9, 9];
  expect(await results[0]()).toEqual({ scores, includesRule: false });
  expect(await results[1]()).toEqual({ scores, includesRule: true });
  expect(await results[2]()).toEqual({ scores, includesRule: true });

  await play(gameId, bea, { confirmGiveUp: true });
  expect(await results[0]()).toEqual({ scores, includesRule: false });
  expect(await results[1]()).toEqual({ scores, includesRule: true, rule: second });
  expect(await results[2]()).toEqual({ scores, includesRule: true, rule: third });
});

test("a sender cannot include a lower score, a missing try or supplied wording", async () => {
  const { gameId } = await openGame();
  const alex = randomUUID();
  await submit(gameId, seven, alex);
  await submit(gameId, nine, alex);
  await play(gameId, alex, { confirmGiveUp: true });

  for (const share of [1, 3]) {
    const refused = await play(gameId, alex, { share });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: expect.any(String) });
  }
  for (const action of [{ share: 2, rule: seven }, { share: [1, 2] }, { share: 0 }, { share: 1.5 }]) {
    expect((await play(gameId, alex, action)).status).toBe(400);
  }
});

test("repeated requests reuse one link per choice, even from two tabs", async () => {
  const { gameId } = await openGame();
  const guest = randomUUID();
  await submit(gameId, practice.winning.rule, guest);
  const share = async (choice: number | string) => {
    const link = await play(gameId, guest, { share: choice });
    expect(link.status).toBe(200);
    return (await link.json()).resultId;
  };
  const [scores, a, b, again] = await Promise.all([share("scores"), share(1), share(1), share("scores")]);
  expect(a).toBe(b);
  expect(scores).toBe(again);
  expect(scores).not.toBe(a);
});

test("Pacific midnight expires the whole link and a previous finish, even on a repeat", async ({ onTestFinished }) => {
  onTestFinished(() => { vi.useRealTimers(); });
  vi.setSystemTime(new Date("2026-07-05T06:59:59Z"));
  const alex = randomUUID();
  const bea = randomUUID();
  const share = async (gameId: string) => {
    await submit(gameId, practice.winning.rule, alex);
    const link = await play(gameId, alex, { share: 1 });
    return (await link.json()).resultId;
  };
  const { gameId } = await openGame();
  const viewResult = await share(gameId);
  await submit(gameId, practice.winning.rule, bea);
  const read = (game: string) => play(game, bea, { viewResult });
  expect(await (await read(gameId)).json()).toEqual({ scores: [10], includesRule: true, rule: practice.winning.rule });

  vi.setSystemTime(new Date("2026-07-05T07:00:00Z"));
  expect((await read(gameId)).status).toBe(409);
  expect((await play(gameId, alex, { share: "scores" })).status).toBe(409);
  const tomorrow = await openGame();
  const expired = await read(tomorrow.gameId);
  expect(expired.status).toBe(404);
  expect(await expired.json()).toEqual({ error: expect.stringContaining("midnight") });
  const fresh = await share(tomorrow.gameId);
  expect(fresh).not.toBe(viewResult);
  const reply = await play(tomorrow.gameId, bea, { viewResult: fresh });
  expect(await reply.json()).toEqual({ scores: [10], includesRule: true });
});

test("a perfect demo example neither unlocks a friend's rule nor earns a link", async () => {
  await simulateJudge();
  const { gameId } = await openPaidGame();
  const alex = randomUUID();
  const bea = randomUUID();
  await submit(gameId, nine, alex);
  await play(gameId, alex, { confirmGiveUp: true });
  const { resultId } = await (await play(gameId, alex, { share: 1 })).json();
  await runOut();
  expect(await (await pick(gameId, { perfect: true })).json()).toMatchObject({ score: 10 });
  expect((await play(gameId, bea, { share: "scores" })).status).toBe(409);
  const reply = await play(gameId, bea, { viewResult: resultId });
  expect(await reply.json()).toEqual({ scores: [9], includesRule: true });
});

test.for([
  ["2026-03-08T08:00:00Z", "2026-03-09T07:00:00Z"],
  ["2026-11-01T07:00:00Z", "2026-11-02T08:00:00Z"],
])("the page and server agree on the next Pacific midnight from %s", async ([start, reset], { onTestFinished }) => {
  onTestFinished(() => { vi.useRealTimers(); });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(start));
  const { gameId, resetInMs } = await openGame();
  const resetAt = Date.parse(reset);
  expect(resetInMs).toBe(resetAt - Date.parse(start));
  const guest = randomUUID();
  await submit(gameId, practice.winning.rule, guest);
  const { resultId } = await (await play(gameId, guest, { share: 1 })).json();
  vi.setSystemTime(resetAt - 1);
  expect((await play(gameId, guest, { viewResult: resultId })).status).toBe(200);
  vi.setSystemTime(resetAt);
  expect((await play(gameId, guest, { viewResult: resultId })).status).toBe(409);
});

// Only a separate Postgres server lets us delay both requests in the middle of a transaction.
test.runIf(process.env.TEST_DATABASE_URL)("a link read or created across midnight gives nothing away", async () => {
  vi.setSystemTime(new Date("2026-12-31T07:59:00Z"));
  const gate = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    const { gameId } = await openGame();
    const alex = randomUUID();
    const bea = randomUUID();
    await submit(gameId, practice.winning.rule, alex);
    await submit(gameId, practice.winning.rule, bea);
    const { resultId } = await (await play(gameId, alex, { share: 1 })).json();

    await gate.connect();
    await gate.query("begin; lock table shared_results in access exclusive mode");
    const read = play(gameId, bea, { viewResult: resultId });
    const create = play(gameId, alex, { share: "scores" });
    await vi.waitFor(async () => {
      const waiting = await gate.query("select 1 from pg_locks where relation = 'shared_results'::regclass and not granted");
      expect(waiting.rowCount).toBe(2);
    });
    vi.setSystemTime(new Date("2026-12-31T08:00:00Z"));
    await gate.query("commit");
    for (const reply of await Promise.all([read, create])) {
      expect(reply.status).toBe(409);
      expect(await reply.json()).toEqual({ error: expect.any(String) });
    }
  } finally {
    vi.useRealTimers();
    await gate.end();
  }
});
