import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { budgetLeft } from "../../../src/server/spending.ts";
import { pick, submit } from "../../../tests/play.ts";
import { leaveInPlay, openPaidGame, simulateJudge, usage, verdictsFor } from "../../../tests/simulated-judge.ts";

// Other tests replay a sequence somebody thought of. This one plays random ones to find the rest.
// If it fails, run it again. A real leak shows up in most runs.
const winning = practice.winning.rule;
const random = (below: number) => Math.floor(Math.random() * below);

/** Does something several times, each at a random moment in the next 300 ms. Notes when each one began and ended. */
function scatter<T>(times: number, act: (n: number) => Promise<T>) {
  return Promise.all(Array.from({ length: times }, async (_, n) => {
    await sleep(random(300));
    const began = performance.now();
    const result = await act(n);
    return { ...result, began, ended: performance.now() };
  }));
}

const firstEnd = (events: { ended: number }[]) => Math.min(...events.map(({ ended }) => ended));

test("while the money runs out, a shown 10/10 rule never scores and a closed game never reopens", { timeout: 60_000 }, async () => {
  let copies = 0;
  for (let round = 0; round < 12; round++) {
    const judge = await simulateJudge({ padded: round % 2 === 0 });
    judge.reply = async (rule) => {
      await sleep(5 + random(50));
      const luck = random(10);
      if (luck === 0) throw new Error("timed out");
      const verdicts = verdictsFor(rule);
      return { answer: { verdicts: luck === 1 ? verdicts.slice(1) : verdicts }, usage };
    };
    const { gameId } = await openPaidGame();
    await leaveInPlay(20_000 + random(250_000)); // Enough for up to 15 readings.
    const guests = Array.from({ length: 8 }, () => randomUUID());

    const [tries, demos, pages] = await Promise.all([
      scatter(40, async (n) => {
        const rule = n % 5 ? `Take umbrella ${random(20)}.` : winning;
        const reply = await submit(gameId, rule, guests[n % 8]);
        return { rule, scored: reply.ok, history: (await reply.json()).history ?? [] };
      }),
      scatter(12, async () => ({ shown: (await pick(gameId, { perfect: true })).ok })),
      scatter(12, async () => ({ closed: (await openGame()).outOfBudget })),
    ]);

    // Once someone has seen the rule or a closed page, nothing that starts later can go back on it.
    const shownAt = firstEnd(demos.filter(({ shown }) => shown));
    const closedAt = Math.min(shownAt, firstEnd(pages.filter(({ closed }) => closed)));
    const copied = tries.filter(({ rule, began }) => rule === winning && began > shownAt);
    copies += copied.length;
    expect(copied.filter(({ scored }) => scored)).toEqual([]);
    expect(pages.filter(({ closed, began }) => began > closedAt && !closed)).toEqual([]);
    expect(demos.filter(({ shown, began }) => began > closedAt && !shown)).toEqual([]);
    expect(tries.filter(({ history }) => history.length > 3)).toEqual([]);
    expect(await budgetLeft("play")).toBeGreaterThanOrEqual(0);

    // When every reading has ended, the page, the demo and the judge agree on whether play is over.
    const { outOfBudget } = await openGame();
    expect((await pick(gameId, { perfect: true })).status).toBe(outOfBudget ? 200 : 409);
    if (outOfBudget) {
      expect((await submit(gameId, winning)).status).toBe(409);
      expect((await submit(gameId, "Be kind.")).status).toBe(503);
    }
  }
  expect(copies).toBeGreaterThan(0); // The rounds did reach the moment this is about.
});
