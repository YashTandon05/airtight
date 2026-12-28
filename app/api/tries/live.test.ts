import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { dailyGame, openToday } from "../../../src/server/daily.ts";
import { openGame } from "../../../src/server/game.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { budgetLeft } from "../../../src/server/spending.ts";
import { pick, play, submit } from "../../../tests/play.ts";
import { leaveInPlay } from "../../../tests/simulated-judge.ts";
import { reading } from "../../../tests/openai-response.ts";

const rule = "Take a single umbrella and never give it away or sell it.";
const paraphrase = "Take just one umbrella. No gifts or sales.";
const seven = practice.examples[1].judgment.verdicts;

// Exercise the deployed configuration on a disposable Postgres schema. Only HTTP is simulated.
describe.runIf(process.env.TEST_DATABASE_URL)("live play", () => {
  const requests: Request[] = [];
  let respond: () => Response;
  beforeEach(async () => {
    await transaction(async (db) => {
      await db.query("truncate daily_games, ledger, paid_calls, daily_calls cascade");
      await db.query("insert into ledger default values");
    });
    requests.length = 0;
    respond = reading;
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      requests.push(new Request(url, init));
      return respond();
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  test("Terra reads original wording and a paraphrase, while a deliberate repeat spends only a try", async () => {
    const { gameId, live } = await openGame();
    expect(live).toBe(true);
    expect((await transaction((db) => dailyGame(db)))?.judgeVersion).toBe("gpt-6.1-terra-v1");
    const guest = randomUUID();
    const first = await submit(gameId, rule, guest);
    expect(first.status).toBe(200);
    const { history: [entry] } = await first.json();
    expect(entry).toEqual({
      rule, score: 7,
      allowedInError: { situation: practice.cases[0].situation, reason: seven[0].reason },
      bannedInError: { situation: practice.cases[2].situation, reason: seven[2].reason },
    });
    const repeated = await submit(gameId, rule, guest);
    expect(await repeated.json()).toEqual({ triesLeft: 1, history: [entry, entry] });
    const last = await submit(gameId, paraphrase, guest);
    expect(await last.json()).toMatchObject({ triesLeft: 0, history: [entry, entry, { rule: paraphrase, score: 7 }] });

    expect(requests).toHaveLength(2);
    for (const [index, request] of requests.entries()) {
      expect(request.url).toBe("https://api.openai.com/v1/responses");
      expect(request.headers.get("authorization")).toBe("Bearer test-key");
      const body = await request.json();
      expect(body).toMatchObject({ model: "gpt-6.1-terra", store: false, reasoning: { effort: "low" }, max_output_tokens: 3000 });
      expect(JSON.parse(body.input)).toEqual({
        setting: practice.setting, rule: [rule, paraphrase][index],
        cases: practice.cases.map(({ id, situation }) => ({ id, situation })),
      });
    }
    expect(await budgetLeft("play")).toBe(14_991_200);
    expect(await budgetLeft("testing")).toBe(5_000_000);
  });

  test("a day opened with Sol keeps its notice, request and prices after the switch", async () => {
    const game = await transaction((db) => openToday(db, "gpt-6.2-sol-v1"));
    respond = () => reading(seven, "gpt-6.2-sol");
    expect(await openGame()).toMatchObject({ gameId: game.id, live: true });
    expect((await submit(game.id, rule)).status).toBe(200);
    expect(await requests[0].json()).toMatchObject({ model: "gpt-6.2-sol", reasoning: { effort: "low" } });
    expect(await budgetLeft("play")).toBe(14_991_200);
    await leaveInPlay(25_000);
    expect((await openGame()).outOfBudget).toBe(true);
    expect((await submit(game.id, rule)).status).toBe(200);
    expect(requests).toHaveLength(1);
  });

  test("Terra can still judge a new rule with 2.5 cents left", async () => {
    const { gameId } = await openGame();
    await leaveInPlay(25_000);
    expect((await openGame()).outOfBudget).toBe(false);
    expect((await submit(gameId, rule)).status).toBe(200);
    expect(await budgetLeft("play")).toBe(20_600);
  });

  test("a failed reading costs money but only the first complete judgment can be reused", async () => {
    const { gameId } = await openGame();
    const guest = randomUUID();
    const action = { submissionId: randomUUID(), rule };
    respond = () => reading(seven.slice(1));
    expect((await play(gameId, guest, action)).status).toBe(503);
    respond = () => reading([{ ...seven[0], reason: " " }, ...seven.slice(1)]);
    expect((await play(gameId, guest, action)).status).toBe(503);
    expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
    expect(await budgetLeft("play")).toBe(14_991_200);

    respond = reading;
    const scored = await (await play(gameId, guest, action)).json();
    expect(scored).toMatchObject({ triesLeft: 2, history: [{ score: 7 }] });
    respond = () => { throw new Error(`Provider timed out reading ${paraphrase}`); };
    expect(await (await submit(gameId, rule)).json()).toEqual(scored);
    const timedOut = await submit(gameId, paraphrase, guest);
    expect(timedOut.status).toBe(503);
    expect(await timedOut.json()).toEqual({ error: "This rule couldn't be scored. No try used." });
    expect((await openGame(guest)).progress).toEqual(scored);
    expect(requests).toHaveLength(4);
    const held = 15_000 + 500 + (await requests[3].arrayBuffer()).byteLength;
    expect(await budgetLeft("play")).toBe(14_986_800 - held);
    expect(await budgetLeft("testing")).toBe(5_000_000);
  });

  test("the last cent buys no Terra call and the perfect demo changes no live result", async () => {
    const { gameId } = await openGame();
    const guest = randomUUID();
    const first = await (await submit(gameId, rule, guest)).json();
    await leaveInPlay(10_000);
    expect((await submit(gameId, paraphrase, guest)).status).toBe(503);
    expect((await openGame()).outOfBudget).toBe(true);
    expect(await (await pick(gameId, { perfect: true })).json()).toMatchObject({ score: 10 });
    expect((await openGame(guest)).progress).toEqual(first);
    expect((await openGame()).progress).toEqual({ triesLeft: 3, history: [] });
    expect(requests).toHaveLength(1);
    expect(await budgetLeft("play")).toBe(10_000);
  });

  test("removing the key cannot turn a spent game back into an affordable one", async () => {
    const { gameId } = await openGame();
    await leaveInPlay(10_000);
    vi.stubEnv("OPENAI_API_KEY", "");
    expect((await openGame()).outOfBudget).toBe(true);
    expect((await pick(gameId, { perfect: true })).status).toBe(200);
    expect((await submit(gameId, rule)).status).toBe(503);
    expect(requests).toHaveLength(0);
    expect(await budgetLeft("play")).toBe(10_000);
  });

  test("a reason quoting another sealed case cannot expose it while the player can revise", async () => {
    const { gameId } = await openGame();
    const guest = randomUUID();
    const hidden = practice.cases[9].situation;
    respond = () => reading([{ ...seven[0], reason: `Compare this with: ${hidden}` }, ...seven.slice(1)]);
    const response = await submit(gameId, rule, guest);
    expect(await response.text()).not.toContain(hidden);
    expect(response.status).toBe(503);
    expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
    expect(await budgetLeft("play")).toBe(14_995_600);
    respond = reading;
    expect((await submit(gameId, rule, guest)).status).toBe(200);
    expect(requests).toHaveLength(2);
  });
});
