import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import { beforeEach, expect, test, vi } from "vitest";
import { leaveInPlay } from "../../tests/simulated-judge.ts";
import { transaction } from "./postgres.ts";
import { budgetLeft, dispatch, settle, type Allowance, type Outcome, type PaidRequest, type Price, type Provider, type Usage } from "./spending.ts";

type Reply = { answer?: string; usage?: Usage };
type Simulated = Provider<Reply> & { sent: PaidRequest[] };

// 500 characters and 500 tokens of framing reserve 1,000 input tokens. With
// 1,000 output tokens, "2¢" can cost at most 2¢.
const full = { inputTokens: 1000, outputTokens: 1000 };
function costing(cents: number): PaidRequest {
  return { model: `${cents}¢`, input: "x".repeat(500), maxOutputTokens: 1000 };
}

/** Prices "2¢" at $10 per million tokens, "3¢" at $15 and so on. No network, key or charge. */
function simulate(respond: () => Reply | Promise<Reply> = () => ({ answer: "ten verdicts", usage: full })): Simulated {
  const sent: PaidRequest[] = [];
  const price = (model: string) => ({ input: parseFloat(model) * 5, output: parseFloat(model) * 5 });
  return {
    sent,
    prices: Object.fromEntries(["1¢", "2¢", "3¢", "297¢", "498¢", "500¢", "1497¢", "1500¢"].map((model) => [model, price(model)])),
    async send(request) {
      sent.push(request);
      return respond();
    },
  };
}

/** Pays for one call. Each comes from a network of its own, so only money can stop it. */
function spend(allowance: Allowance, cents: number, provider = simulate()) {
  return dispatch({ allowance, network: randomUUID() }, provider, costing(cents));
}

/** Drops the server's connection, as a new process would. */
async function restart() {
  const server = globalThis as { airtightDb?: Promise<{ close?: () => Promise<void> }> };
  const db = await server.airtightDb;
  server.airtightDb = undefined;
  await db?.close?.();
}

const timeOut = () => Promise.reject(new Error("timed out"));

function callId(outcome: Outcome<Reply>) {
  if (outcome.status !== "unconfirmed") throw new Error(`Expected an unconfirmed call, not ${outcome.status}`);
  return outcome.callId;
}

const unreachable = "postgres://nobody@127.0.0.1:1/none";
const openLedger = () => transaction((db) => db.query("insert into ledger default values"));

beforeEach(async () => {
  await transaction((db) => db.query("truncate ledger, paid_calls, daily_calls"));
  await openLedger();
});

// The first round only opens a second connection. Later rounds truly collide.
const rounds = Array.from({ length: 20 }, (_, round) => round);

test("with 3¢ left, only one of two simultaneous 2¢ requests is sent", async () => {
  await leaveInPlay(30_000);
  for (const _ of rounds) {
    expect(await budgetLeft("play")).toBe(30_000);
    const provider = simulate(timeOut);
    const outcomes = await Promise.all([spend("play", 2, provider), spend("play", 2, provider)]);
    expect(provider.sent).toHaveLength(1);
    expect(outcomes).toContainEqual({ status: "refused", reason: "over budget" });
    // The provider turns out to have charged nothing, so the next round has 3¢ again.
    await settle(callId(outcomes.find(({ status }) => status !== "refused")!), { inputTokens: 0, outputTokens: 0 });
  }
});

test("without a ledger, no call is sent", async () => {
  await transaction((db) => db.query("truncate ledger"));
  const provider = simulate();
  expect(await spend("testing", 1, provider)).toEqual({ status: "refused", reason: "no ledger" });
  expect(await spend("play", 1, provider)).toEqual({ status: "refused", reason: "no ledger" });
  expect(await budgetLeft("play")).toBe(0);
  expect(provider.sent).toEqual([]);
});

test.each([
  ["missing", undefined],
  ["zero", { input: 0, output: 5 }],
  ["negative", { input: 5, output: -5 }],
  ["incomplete", { input: 5 } as Price],
  ["not a number", { input: NaN, output: 5 }],
])("a price that is %s blocks the call", async (_, price) => {
  const provider = { ...simulate(), prices: (price ? { mystery: price } : {}) as Record<string, Price> };
  const request = { model: "mystery", input: "rule", maxOutputTokens: 1000 };
  expect(await dispatch({ allowance: "testing" }, provider, request)).toEqual({ status: "refused", reason: "unknown price" });
  expect(provider.sent).toEqual([]);
});

test.each([
  ["16,001 bytes of input", { input: "x".repeat(16_001) }],
  ["multibyte input over the limit", { input: "é".repeat(8001) }],
  ["4,001 output tokens", { maxOutputTokens: 4001 }],
  ["no output limit", { maxOutputTokens: Infinity }],
  ["an unset output limit", { maxOutputTokens: undefined as unknown as number }],
  ["a negative output limit", { maxOutputTokens: -1000 }],
])("%s blocks the call", async (_, change) => {
  const provider = simulate();
  expect(await dispatch({ allowance: "testing" }, provider, { ...costing(1), ...change })).toEqual({ status: "refused", reason: "too large" });
  expect(provider.sent).toEqual([]);
});

test("a call at both size limits is sent", async () => {
  const request = { model: "1¢", input: "x".repeat(16_000), maxOutputTokens: 4000 };
  expect(await dispatch({ allowance: "testing" }, simulate(), request)).toMatchObject({ status: "settled" });
});

test("known usage replaces the reservation, so the rest of it can be spent again", async () => {
  const half = simulate(() => ({ usage: { inputTokens: 500, outputTokens: 500 } }));
  expect(await budgetLeft("testing")).toBe(5_000_000);
  await spend("testing", 498, half);
  expect(await budgetLeft("testing")).toBe(2_510_000);
});

test("a failed call that reports usage is charged", async () => {
  const failed = simulate(() => ({ usage: { inputTokens: 1000, outputTokens: 0 } }));
  expect(await spend("play", 2, failed)).toEqual({
    status: "settled", charged: 10_000, reply: { usage: { inputTokens: 1000, outputTokens: 0 } },
  });
  expect(await budgetLeft("play")).toBe(14_990_000);
});

test("a charge rounds up to the next millionth of a dollar", async () => {
  const provider = { ...simulate(() => ({ usage: { inputTokens: 3, outputTokens: 1 } })), prices: { small: { input: 0.1, output: 0.4 } } };
  await dispatch({ allowance: "testing" }, provider, { model: "small", input: "rule", maxOutputTokens: 1000 });
  expect(await budgetLeft("testing")).toBe(4_999_999);
});

test("a bill above the reservation is recorded in full and counts against the $20 total", async () => {
  await spend("testing", 498, simulate(() => ({ usage: { inputTokens: 1000, outputTokens: 1040 } })));
  expect(await budgetLeft("testing")).toBe(-79_600);
  expect(await budgetLeft("play")).toBe(14_920_400);
  expect(await spend("play", 1497)).toEqual({ status: "refused", reason: "over budget" });
});

const unbilled: [string, () => Reply | Promise<Reply>][] = [
  ["times out", timeOut],
  ["throws", () => { throw new Error("socket closed"); }],
  ["reports no usage", () => ({ answer: "ten verdicts" })],
  ["reports broken usage", () => ({ usage: { inputTokens: NaN, outputTokens: 10 } })],
  ["reports negative usage", () => ({ usage: { inputTokens: 10, outputTokens: -10 } })],
  ["reports half its usage", () => ({ usage: { inputTokens: 10 } as Usage })],
];

test.each(unbilled)("a call that %s keeps its full reservation until its bill is known", async (_, respond) => {
  const call = callId(await spend("play", 2, simulate(respond)));
  expect(await budgetLeft("play")).toBe(14_980_000);
  expect(await settle(call, { inputTokens: 1000, outputTokens: 0 })).toBe(true);
  expect(await budgetLeft("play")).toBe(14_990_000);
});

test("a provider exception cannot leave the rule, a quote or the explanation in an error trace", async () => {
  const provider = simulate(async () => {
    const cause = new Error("The chartreuse clause has no deadline.");
    throw Object.assign(new Error("Rejected: Carry a marzipan umbrella.", { cause }), {
      request: { input: "Carry a marzipan umbrella." }, response: { excerpt: "pistachio" },
    });
  });
  const result = await spend("play", 2, provider);
  expect(result).toMatchObject({ status: "unconfirmed", error: expect.any(Error) });
  expect(inspect(result, { depth: Infinity, showHidden: true })).not.toMatch(/marzipan|chartreuse|pistachio/);
  expect(await budgetLeft("play")).toBe(14_980_000);
});

test("a provider that never answers is given up on after a minute and keeps its full reservation", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    const provider = simulate(() => new Promise(() => {}));
    const outcome = spend("play", 2, provider);
    await vi.waitFor(() => expect(provider.sent).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await outcome).toMatchObject({ status: "unconfirmed", error: expect.any(Error) });
    expect(await budgetLeft("play")).toBe(14_980_000);
  } finally {
    vi.useRealTimers();
  }
});

test("a call is settled once, even when two bills arrive together", async () => {
  const bill = { inputTokens: 1000, outputTokens: 0 };
  for (const round of rounds) {
    const call = callId(await spend("play", 2, simulate(timeOut)));
    const settled = await Promise.all([settle(call, bill), settle(call, bill)]);
    expect(settled.toSorted()).toEqual([false, true]);
    expect(await settle(call, { inputTokens: 0, outputTokens: 0 })).toBe(false);
    expect(await budgetLeft("play")).toBe(15_000_000 - 10_000 * (round + 1));
  }
});

test("only a known bill can settle a call", async () => {
  const call = callId(await spend("play", 2, simulate(timeOut)));
  await expect(settle(call, { inputTokens: NaN, outputTokens: 0 })).rejects.toThrow("whole numbers");
  expect(await budgetLeft("play")).toBe(14_980_000);
});

test("the reservation is saved before the call is sent", async () => {
  const provider = simulate(async () => {
    expect(await budgetLeft("play")).toBe(14_980_000);
    return { usage: full };
  });
  expect(await spend("play", 2, provider)).toMatchObject({ status: "settled" });
});

test("only eight networks can hold live readings at once, and settlement frees a place", async () => {
  const { promise, resolve } = Promise.withResolvers<Reply>();
  const held = simulate(() => promise);
  const pending = Array.from({ length: 8 }, () => spend("play", 1, held));
  const other = simulate();
  try {
    await vi.waitFor(() => expect(held.sent).toHaveLength(8));
    // A ninth network can't tie up more money, but a separate evaluation is unaffected.
    expect(await spend("play", 1, other)).toEqual({ status: "refused", reason: "slow down" });
    expect(await budgetLeft("play")).toBe(14_920_000);
    expect(other.sent).toHaveLength(0);
    expect(await spend("testing", 1, other)).toMatchObject({ status: "settled" });
  } finally {
    resolve({ usage: full });
    await Promise.all(pending);
  }
  expect(await spend("play", 1, other)).toMatchObject({ status: "settled" });
});

test("rotating networks cannot start more than 24 calls in any minute, even across midnight", async () => {
  const start = Date.parse("2026-07-06T06:59:30Z");
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  const provider = simulate();
  try {
    for (let i = 0; i < 23; i++) await spend("play", 1, provider);
    vi.setSystemTime(start + 59_999);
    const race = await Promise.all([spend("play", 1, provider), spend("play", 1, provider)]);
    expect(race).toContainEqual({ status: "refused", reason: "slow down" });
    expect(provider.sent).toHaveLength(24);
    vi.setSystemTime(start + 60_000);
    expect(await spend("play", 1, provider)).toMatchObject({ status: "settled" });
  } finally {
    vi.useRealTimers();
  }
});

test("all play shares $3 per rolling 24 hours including unknown bills, even when networks race", async () => {
  const start = Date.parse("2026-07-06T06:59:59Z");
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  const provider = simulate(timeOut);
  try {
    await spend("play", 297);
    vi.setSystemTime(start + 2_000);
    const race = await Promise.all([spend("play", 2, provider), spend("play", 2, provider)]);
    expect(race).toContainEqual({ status: "refused", reason: "play paused" });
    expect(provider.sent).toHaveLength(1);
    expect(await spend("play", 1)).toMatchObject({ status: "settled" });
    vi.setSystemTime(start + 86_399_999);
    expect(await spend("play", 1)).toEqual({ status: "refused", reason: "play paused" });
    expect(await spend("testing", 1)).toMatchObject({ status: "settled" });
    vi.setSystemTime(start + 86_400_000);
    expect(await spend("play", 297)).toMatchObject({ status: "settled" });
    expect(await budgetLeft("play")).toBe(9_030_000);
  } finally {
    vi.useRealTimers();
  }
});

test("changing a request after it was measured can't change what is sent", async () => {
  const provider = simulate();
  const request = costing(2);
  const outcome = dispatch({ allowance: "play", network: "home" }, provider, request);
  Object.assign(request, { model: "1500¢", input: "x".repeat(1_000_000), maxOutputTokens: 128_000 });
  expect(await outcome).toMatchObject({ status: "settled" });
  expect(provider.sent).toEqual([costing(2)]);
});

test("a bill that can't be recorded comes back with its call and answer", async () => {
  const reply = { answer: "ten verdicts", usage: full };
  const provider = simulate(async () => {
    vi.stubEnv("DATABASE_URL", unreachable);
    await restart();
    return reply;
  });
  try {
    expect(await spend("play", 2, provider)).toMatchObject({
      status: "unconfirmed", callId: expect.any(String), reply, error: expect.any(Error),
    });
  } finally {
    vi.unstubAllEnvs();
    await restart();
  }
});

test("each retry needs a reservation of its own, and nothing retries by itself", async () => {
  await leaveInPlay(30_000);
  const provider = simulate(timeOut);
  expect(await spend("play", 2, provider)).toMatchObject({ status: "unconfirmed" });
  expect(provider.sent).toHaveLength(1);
  expect(await spend("play", 2, provider)).toEqual({ status: "refused", reason: "over budget" });
  expect(provider.sent).toHaveLength(1);
  expect(await spend("play", 1, provider)).toMatchObject({ status: "unconfirmed" });
  expect(await budgetLeft("play")).toBe(0);
});

test("testing and play can't borrow from each other, even when both ask at once", async () => {
  const provider = simulate();
  await leaveInPlay(50_000);
  await spend("testing", 498, provider);
  const outcomes = await Promise.all([
    spend("testing", 2, provider), spend("play", 2, provider),
    spend("testing", 2, provider), spend("play", 3, provider),
  ]);
  expect(outcomes.map(({ status }) => status).toSorted()).toEqual(["refused", "settled", "settled", "settled"]);
  expect([await budgetLeft("testing"), await budgetLeft("play")]).toEqual([0, 0]);
  expect(await spend("testing", 1, provider)).toEqual({ status: "refused", reason: "over budget" });
  expect(await spend("play", 1, provider)).toEqual({ status: "refused", reason: "over budget" });
  expect(provider.sent).toHaveLength(4);
});

test("an exhausted testing allowance leaves play alone", async () => {
  await leaveInPlay(30_000);
  await spend("testing", 500);
  expect(await spend("testing", 1)).toEqual({ status: "refused", reason: "over budget" });
  expect(await spend("play", 3)).toMatchObject({ status: "settled" });
});

test("a second ledger can't be opened to get the money back", async () => {
  await leaveInPlay(30_000);
  await spend("play", 3);
  await expect(openLedger()).rejects.toThrow("ledger_pkey");
  expect(await budgetLeft("play")).toBe(0);
});

test("the balance and an unknown bill survive a restart across Pacific midnight", async () => {
  const folder = mkdtempSync(join(tmpdir(), "airtight-"));
  vi.stubEnv("AIRTIGHT_PGDATA", folder);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T07:59:59Z") });
  try {
    await restart();
    if (!process.env.DATABASE_URL) await openLedger(); // The folder starts empty. A Postgres server keeps its ledger.
    await leaveInPlay(30_000);
    const late = callId(await spend("play", 2, simulate(timeOut)));
    vi.setSystemTime(new Date("2026-12-26T08:00:01Z"));
    await restart();
    expect(await budgetLeft("play")).toBe(10_000);
    expect(await spend("play", 2)).toEqual({ status: "refused", reason: "over budget" });
    expect(await settle(late, { inputTokens: 0, outputTokens: 0 })).toBe(true);
    expect(await spend("play", 3)).toMatchObject({ status: "settled" });
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await restart();
    rmSync(folder, { recursive: true });
  }
});

test("the minute limit survives Pacific midnight while the network's daily count resets", async () => {
  const start = Date.parse("2026-12-26T07:59:59Z");
  const call = () => dispatch({ allowance: "play", network: "shared" }, simulate(), costing(1));
  vi.useFakeTimers({ toFake: ["Date"], now: start });
  try {
    for (let i = 0; i < 6; i++) await call();
    vi.setSystemTime(start + 2000);
    expect(await call()).toEqual({ status: "refused", reason: "slow down" });
    for (let minute = 1; minute <= 2; minute++) {
      vi.setSystemTime(start + minute * 60_000);
      for (let i = 0; i < 6; i++) expect(await call()).toMatchObject({ status: "settled" });
    }
    expect(await call()).toEqual({ status: "refused", reason: "too many calls" });
  } finally {
    vi.useRealTimers();
  }
});

test("the first paid call after the minute expires deletes the networks kept from the day before", async () => {
  const call = (network: string) => dispatch({ allowance: "play", network }, simulate(), costing(1));
  // Nothing else shows what is kept, so read the table.
  const kept = () => transaction(async (db) => {
    const { rows } = await db.query<{ network: string }>("select network from daily_calls order by network");
    return rows.map(({ network }) => network);
  });
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T07:59:59Z") });
  try {
    await call("first");
    await call("second");
    expect(await kept()).toEqual(["first", "second"]);
    vi.setSystemTime(new Date("2026-12-26T08:01:00Z"));
    await call("third");
    expect(await kept()).toEqual(["third"]);
  } finally {
    vi.useRealTimers();
  }
});

test("an unreachable ledger blocks the call", async () => {
  vi.stubEnv("DATABASE_URL", unreachable);
  const provider = simulate();
  try {
    await restart();
    await expect(spend("play", 1, provider)).rejects.toThrow();
    expect(provider.sent).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
    await restart();
  }
});
