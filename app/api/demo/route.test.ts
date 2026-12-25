import { randomUUID } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { pick, play, submit } from "../../../tests/play.ts";
import { openPaidGame, runOut, simulateJudge } from "../../../tests/simulated-judge.ts";
import { POST } from "./route.ts";

afterEach(() => void vi.useRealTimers());

test("choosing an example returns its score and one reason for each kind of miss, and nothing else", async () => {
  const response = await pick((await openGame()).gameId, { exampleId: "b" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    score: 7,
    allowedInError: {
      situation: "Mia takes an umbrella and keeps it at home for good.",
      reason: "Mia takes only one and never gives or sells it. The rule doesn't say to bring it back.",
    },
    bannedInError: {
      situation: "Ana takes two umbrellas, one for Ana and one to hold over a friend. Ana brings both back the next morning.",
      reason: "Ana takes two umbrellas. The rule allows only one.",
    },
  });
});

test("an unknown example has no score", async () => {
  const response = await pick((await openGame()).gameId, { exampleId: "z" });
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "That example isn't in this puzzle." });
});

test("an example picked on yesterday's page isn't scored against today's puzzle", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const yesterday = await openGame();
  vi.setSystemTime(new Date("2026-07-06T20:00:00Z"));
  await openGame();
  const response = await pick(yesterday.gameId, { exampleId: "b" });
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: "This game has ended. Refresh for today's puzzle." });
});

const gameId = randomUUID();
test.each(["", "null", "{}", '{"exampleId":"b"}', `{"gameId":"${gameId}"}`, `{"gameId":"${gameId}","exampleId":7}`])(
  "the malformed request %j is refused",
  async (body) => {
    const response = await POST(new Request("http://localhost/api/demo", { method: "POST", body }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Choose one example." });
  },
);

const eight = practice.examples[5].rule;

test("a perfect example stays hidden while Airtight can still pay for a reading", async () => {
  await simulateJudge();
  const { gameId } = await openPaidGame();
  const hidden = await pick(gameId, { perfect: true });
  expect(hidden.status).toBe(409);
  expect(await hidden.text()).not.toContain(practice.winning.rule);
  await runOut();
  const shown = await pick(gameId, { perfect: true });
  expect(shown.status).toBe(200);
  expect(await shown.json()).toEqual({ score: 10, rule: practice.winning.rule });
});

test("exploring a perfect example leaves a live 8/10 and its two tries as they were", async () => {
  const judge = await simulateJudge();
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const before = await (await submit(gameId, eight, guest)).json();
  expect(before).toMatchObject({ triesLeft: 2, history: [{ score: 8 }] });
  // Another player already had the winning rule read, so its score is free.
  await submit(gameId, practice.winning.rule);
  await runOut();
  expect((await submit(gameId, practice.winning.rule)).status).toBe(200);

  expect(await (await pick(gameId, { perfect: true })).json()).toMatchObject({ score: 10 });
  expect((await openGame(guest)).progress).toEqual(before);
  // Whatever waits for a finished game stays locked, and the rule on show can't score live.
  expect((await play(gameId, guest, { revealExample: true })).status).toBe(409);
  const copied = await submit(gameId, practice.winning.rule, guest);
  expect(copied.status).toBe(409);
  expect(await copied.json()).toEqual({ error: expect.stringContaining("No try used.") });
  expect((await openGame(guest)).progress).toEqual(before);
  expect(judge.sent).toHaveLength(2);

  const finished = await (await play(gameId, guest, { confirmGiveUp: true })).json();
  expect(finished).toMatchObject({ history: [{ score: 8 }], finish: { bestIndex: 0 } });
});

test("a player who found the winning rule can still recover that score after the demo shows it", async () => {
  await simulateJudge();
  const { gameId } = await openPaidGame();
  const guest = randomUUID();
  const action = { submissionId: randomUUID(), rule: practice.winning.rule };
  const finished = await (await play(gameId, guest, action)).json();
  await runOut();
  await pick(gameId, { perfect: true });
  expect(await (await play(gameId, guest, action)).json()).toEqual(finished);
});

test("without a ledger nothing was spent, so the perfect example stays hidden", async () => {
  await simulateJudge();
  const { gameId } = await openPaidGame();
  await transaction((db) => db.query("truncate ledger"));
  expect((await openGame()).outOfBudget).toBe(false);
  expect((await pick(gameId, { perfect: true })).status).toBe(409);
  const refused = await submit(gameId, eight);
  expect(refused.status).toBe(503);
  expect(await refused.json()).toEqual({ error: "This rule couldn't be scored. No try used." });
});
