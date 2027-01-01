import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { measurements } from "../../../src/server/measurements.ts";
import { budgetLeft } from "../../../src/server/spending.ts";
import { pick, submit } from "../../../tests/play.ts";
import { leaveInPlay, openPaidGame, simulateJudge, usage } from "../../../tests/simulated-judge.ts";
import { verdictsFor } from "../../../tests/openai-response.ts";

// Other tests replay a sequence somebody thought of. This one plays random ones to find the rest.
// If a check fails, that's a real bug, even if the next run passes. Every run plays different games.
const winning = practice.winning.rule;
const random = (below: number) => Math.floor(Math.random() * below);

afterEach(() => void vi.useRealTimers());

/** Does something several times, each at a random moment in the next 300 ms. */
function scatter(times: number, act: (n: number) => Promise<unknown>) {
  return Promise.all(Array.from({ length: times }, async (_, n) => {
    await sleep(random(300));
    await act(n);
  }));
}

/** Keeps a log of what each request returned and when it began and ended. */
function logged<Args extends unknown[], Reply>(send: (...args: Args) => Promise<Reply>) {
  const log: (Reply & { began: number; ended: number })[] = [];
  return Object.assign(async (...args: Args) => {
    const began = performance.now();
    const reply = await send(...args);
    log.push({ ...reply, began, ended: performance.now() });
    return reply;
  }, { log });
}

const firstEnd = (events: { ended: number }[]) => Math.min(...events.map(({ ended }) => ended));

test("while the money runs out, a shown 10/10 rule never scores and a closed game never reopens", { timeout: 120_000 }, async () => {
  for (let round = 0; round < 12; round++) {
    vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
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

    const tryRule = logged(async (rule: string, guest?: string) => {
      const reply = await submit(gameId, rule, guest);
      return { rule, status: reply.status, history: (await reply.json()).history ?? [] };
    });
    const openDemo = logged(async () => ({ shown: (await pick(gameId, { perfect: true })).ok }));
    const openPage = logged(async () => ({ closed: (await openGame()).outOfBudget }));
    /** Opens the page. If play is over, a new guest looks up the rule in the demo and submits it at once. */
    const visit = async () => {
      if ((await openPage()).closed && (await openDemo()).shown) await tryRule(winning);
    };

    await Promise.all([
      scatter(40, async (n) => {
        const { status } = await tryRule(n % 5 ? `Take umbrella ${random(20)}.` : winning, guests[n % 8]);
        if (status === 503) await visit(); // The money may have run out.
      }),
      scatter(12, openDemo),
      scatter(12, openPage),
    ]);

    // When every reading has ended, the page, the demo and the judge agree on whether play is over.
    const { outOfBudget } = await openGame();
    expect((await pick(gameId, { perfect: true })).status).toBe(outOfBudget ? 200 : 409);
    if (outOfBudget) expect((await tryRule("Be kind.")).status).toBe(503);

    // A reading that timed out holds its money for 75 seconds, which keeps the game open. Let them pass and spend
    // the rest, so that every round ends with someone copying the rule, however fast or slow the machine is.
    vi.setSystemTime(new Date("2026-07-05T20:01:16Z"));
    await leaveInPlay(20_000); // Too little for even a short rule.
    await visit();

    // Once someone has seen the rule or a closed page, nothing that starts later can go back on it.
    const [tries, demos, pages] = [tryRule.log, openDemo.log, openPage.log];
    const shownAt = firstEnd(demos.filter(({ shown }) => shown));
    const closedAt = Math.min(shownAt, firstEnd(pages.filter(({ closed }) => closed)));
    const copied = tries.filter(({ rule, began }) => rule === winning && began >= shownAt);
    expect(copied.length).toBeGreaterThan(0); // The round did reach the moment this is about.
    expect(copied.filter(({ status }) => status !== 409)).toEqual([]);
    expect(pages.filter(({ closed, began }) => began >= closedAt && !closed)).toEqual([]);
    expect(demos.filter(({ shown, began }) => began >= closedAt && !shown)).toEqual([]);
    expect(tries.filter(({ history }) => history.length > 3)).toEqual([]);
    const left = await budgetLeft("play");
    expect(left).toBeGreaterThanOrEqual(0);

    // Whatever collided or failed, the counts match the replies, the provider and the ledger.
    const { days: [day], unmeasured } = await measurements();
    const replies = (status: number) => tries.filter((reply) => reply.status === status).length;
    expect({ scored: day.tries, unscored: day.failed_submissions + day.budget_refusals }).toEqual({ scored: replies(200), unscored: replies(503) });
    expect(day.judgments + day.unused_readings).toBe(judge.sent.length);
    expect(day.fresh_tries).toBeLessThanOrEqual(day.judgments);
    expect(day.network_refusals).toBe(replies(429));
    const earlier = unmeasured.reduce((sum, cost) => sum + cost.charged, 0);
    expect(earlier + day.cost.charged + day.cost.held).toBe(15_000_000 - left);
  }
});
