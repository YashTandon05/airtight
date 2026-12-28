import { randomUUID } from "node:crypto";
import { expect, vi } from "vitest";
import { openGame } from "../src/server/game.ts";
import { judges, paidJudge } from "../src/server/judge.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft, dispatch, type PaidRequest, type Usage } from "../src/server/spending.ts";
import { verdictsFor } from "./openai-response.ts";

type Reply = { answer?: unknown; usage?: Usage };
type Answer = (rule: string) => Reply | Promise<Reply>;

/** Every simulated reading reserves 5¢ and is billed 1.5¢. */
export const usage = { inputTokens: 1000, outputTokens: 500 };

/**
 * A paid judge with a simulated provider. No network, key or charge.
 * Without padding, a longer rule reserves more.
 */
export async function simulateJudge({ padded = true } = {}) {
  await transaction(async (db) => {
    // Reports and daily totals survive game deletion. Each test starts without either.
    await db.query("truncate daily_games, ledger, paid_calls, daily_calls, daily_totals, reports cascade");
    await db.query("insert into ledger default values");
  });
  const simulated = {
    /** The full input of each request that reached the provider. */
    sent: [] as PaidRequest[],
    reply: ((rule) => ({ answer: { verdicts: verdictsFor(rule) }, usage })) as Answer,
    /** Holds every answer back until the test calls the function this returns. */
    holdAnswers(answer?: Answer) {
      const { promise, resolve } = Promise.withResolvers<void>();
      const reply = answer ?? simulated.reply;
      simulated.reply = async (rule) => {
        await promise;
        return reply(rule);
      };
      return resolve;
    },
    /** Moves the clock to this time before each answer. */
    answerAt(time: string) {
      const { reply } = simulated;
      simulated.reply = (rule) => {
        vi.setSystemTime(new Date(time));
        return reply(rule);
      };
    },
  };
  const judge = paidJudge(
    {
      prices: { simulated: { input: 10, output: 10 } },
      async send(request) {
        simulated.sent.push(request);
        return simulated.reply(JSON.parse(request.input).rule);
      },
    },
    (input) => {
      const text = JSON.stringify(input);
      // 3,500 bytes and 500 tokens of framing reserve 4,000 input tokens.
      const padding = padded ? " ".repeat(3500 - Buffer.byteLength(text)) : "";
      return { model: "simulated", input: text + padding, maxOutputTokens: 1000 };
    },
  );
  judges["simulated-v1"] = judge;
  return Object.assign(simulated, { fresh: judge.fresh });
}

/** Opens today's game with the simulated judge instead of fixed readings. */
export async function openPaidGame() {
  const { gameId } = await openGame();
  await transaction((db) => db.query("update daily_games set judge_version = 'simulated-v1' where id = $1", [gameId]));
  return openGame();
}

/** An answer that never arrives. Nobody knows what it cost. */
export const timeOut = () => Promise.reject(new Error("Timed out"));

/**
 * Waits until this many submissions share someone else's reading. `openGame` already says a guest is waiting while
 * their request arrives. If the reading ends that early, they never shared it, and they can pay for a new one.
 */
export const untilWaiting = (submissions = 1) => vi.waitFor(async () => {
  const { rows } = await transaction((db) => db.query("select 1 from submissions where waiting_until is not null"));
  expect(rows).toHaveLength(submissions);
}, { timeout: 5000 });

/** Spends the play allowance down to this many millionths of a dollar. */
export async function leaveInPlay(left: number) {
  const amount = (await budgetLeft("play")) - left;
  const provider = {
    prices: { earlier: { input: 1e-6, output: amount } },
    send: async () => ({ usage: { inputTokens: 0, outputTokens: 1 } }),
  };
  await dispatch({ allowance: "play", network: randomUUID() }, provider, { model: "earlier", input: "", maxOutputTokens: 1 });
}

/** Leaves just too little for another reading. */
export const runOut = () => leaveInPlay(49_999);
