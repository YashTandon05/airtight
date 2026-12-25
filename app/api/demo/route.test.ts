import { randomUUID } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { play, submit } from "../../../tests/play.ts";
import { leaveInPlay, openPaidGame, simulateJudge } from "../../../tests/simulated-judge.ts";
import { POST } from "./route.ts";

afterEach(() => void vi.useRealTimers());

function send(body: string) {
  return POST(new Request("http://localhost/api/demo", { method: "POST", body }));
}

/** Picks an example on a page that was opened just now. */
async function choose(choice: object) {
  const { gameId } = await openGame();
  return send(JSON.stringify({ gameId, ...choice }));
}

test("choosing an example returns its score and one reason for each kind of miss, and nothing else", async () => {
  const response = await choose({ exampleId: "b" });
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
  const response = await choose({ exampleId: "z" });
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "That example isn't in this puzzle." });
});

test("an example picked on yesterday's page isn't scored against today's puzzle", async () => {
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const yesterday = await openGame();
  vi.setSystemTime(new Date("2026-07-06T20:00:00Z"));
  await openGame();
  const response = await send(JSON.stringify({ gameId: yesterday.gameId, exampleId: "b" }));
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: "This game has ended. Refresh for today's puzzle." });
});

const gameId = randomUUID();
test.each(["", "null", "{}", '{"exampleId":"b"}', `{"gameId":"${gameId}"}`, `{"gameId":"${gameId}","exampleId":7}`])(
  "the malformed request %j is refused",
  async (body) => {
    const response = await send(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Choose one example." });
  },
);

const eight = practice.examples[5].rule;

/** A player scores 8/10 with a paid judge. Then the money runs out. */
async function runOutAfterEight(guest: string) {
  await transaction(async (db) => {
    await db.query("truncate daily_games, ledger, paid_calls, daily_calls cascade");
    await db.query("insert into ledger default values");
  });
  const judge = simulateJudge();
  const { gameId } = await openPaidGame();
  await submit(gameId, eight, guest);
  return { gameId, judge, runOut: () => leaveInPlay(49_999) };
}

test("a perfect example stays hidden while anyone can still pay for a reading", async () => {
  const { runOut } = await runOutAfterEight(randomUUID());
  const hidden = await choose({ perfect: true });
  expect(hidden.status).toBe(409);
  expect(await hidden.text()).not.toContain(practice.winning.rule);
  await runOut();
  const shown = await choose({ perfect: true });
  expect(shown.status).toBe(200);
  expect(await shown.json()).toEqual({ score: 10, rule: practice.winning.rule });
});

test("exploring a perfect example leaves a live 8/10 and its two tries as they were", async () => {
  const guest = randomUUID();
  const { gameId, judge, runOut } = await runOutAfterEight(guest);
  await runOut();
  const before = (await openGame(guest)).progress;
  expect(before).toMatchObject({ triesLeft: 2, history: [{ score: 8 }] });
  expect(before.finish).toBeUndefined();

  expect(await (await choose({ perfect: true })).json()).toMatchObject({ score: 10 });
  expect((await openGame(guest)).progress).toEqual(before);
  // Whatever waits for a finished game stays locked, and the wording earns nothing live.
  expect((await play(gameId, guest, { revealExample: true })).status).toBe(409);
  expect((await submit(gameId, practice.winning.rule, guest)).status).toBe(503);
  expect((await openGame(guest)).progress).toEqual(before);
  expect(judge.sent).toHaveLength(1);

  const finished = await (await play(gameId, guest, { confirmGiveUp: true })).json();
  expect(finished).toMatchObject({ history: [{ score: 8 }], finish: { bestIndex: 0 } });
});
