import { randomUUID } from "node:crypto";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../src/server/game.ts";
import { judges, paidJudge } from "../src/server/judge.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft, dispatch, type Usage } from "../src/server/spending.ts";

type Reply = { answer?: unknown; usage?: Usage };

/** Every simulated reading reserves 5¢ and is billed 1.5¢. */
export const usage = { inputTokens: 1000, outputTokens: 500 };

/** The practice puzzle's fixed reading, or a 7/10 reading for any other rule. */
export function verdictsFor(rule: string) {
  const known = [...practice.examples, practice.winning].find((entry) => entry.rule === rule);
  return (known ?? practice.examples[1]).judgment.verdicts;
}

/** Puts a paid judge behind a simulated provider. No network, key or charge. */
export function simulateJudge() {
  const simulated = {
    /** The full input of each request that reached the provider. */
    sent: [] as string[],
    reply: (rule: string): Reply | Promise<Reply> => ({ answer: { verdicts: verdictsFor(rule) }, usage }),
  };
  judges["simulated-v1"] = paidJudge(
    {
      prices: { simulated: { input: 10, output: 10 } },
      async send({ input }) {
        simulated.sent.push(input);
        return simulated.reply(JSON.parse(input).rule);
      },
    },
    (input) => {
      const text = JSON.stringify(input);
      // 3,500 bytes and 500 tokens of framing reserve 4,000 input tokens.
      return { model: "simulated", input: text + " ".repeat(3500 - Buffer.byteLength(text)), maxOutputTokens: 1000 };
    },
  );
  return simulated;
}

/** Opens today's game with the simulated judge instead of fixed readings. */
export async function openPaidGame(guest?: string) {
  const { gameId } = await openGame();
  await transaction((db) => db.query("update daily_games set judge_version = 'simulated-v1' where id = $1", [gameId]));
  return openGame(guest);
}

/** Spends the play allowance down to this many millionths of a dollar. */
export async function leaveInPlay(left: number) {
  const amount = (await budgetLeft("play")) - left;
  const provider = {
    prices: { earlier: { input: 1e-6, output: amount } },
    send: async () => ({ usage: { inputTokens: 0, outputTokens: 1 } }),
  };
  await dispatch({ allowance: "play", network: randomUUID() }, provider, { model: "earlier", input: "", maxOutputTokens: 1 });
}
