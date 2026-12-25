import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { transaction } from "../../../src/server/postgres.ts";
import { POST as demo } from "../demo/route.ts";
import { POST } from "./route.ts";

const origin = "http://localhost";
const rule = "Take only one umbrella. Never give or sell it to anyone.";

function submit(gameId: string, wording: string, guest: string = randomUUID()) {
  return play(gameId, guest, { submissionId: randomUUID(), rule: wording });
}

function play(gameId: string, guest: string, action: object) {
  return POST(new NextRequest(`${origin}/api/tries`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: `airtight-guest=${guest}` },
    body: JSON.stringify({ gameId, ...action }),
  }));
}

test("a guest scores 7, resumes with two tries and gets only one miss each way", async () => {
  const guest = randomUUID();
  const game = await openGame(guest);
  expect(game.progress).toEqual({ triesLeft: 3, history: [] });
  const response = await submit(game.gameId, rule, guest);
  expect(response.status).toBe(200);
  const progress = {
    triesLeft: 2,
    history: [{
      rule,
      score: 7,
      allowedInError: {
        situation: "Mia takes an umbrella and keeps it at home for good.",
        reason: "Mia takes only one and never gives or sells it. The rule doesn't say to bring it back.",
      },
      bannedInError: {
        situation: "Ana takes two umbrellas, one for Ana and one to hold over a friend. Ana brings both back the next morning.",
        reason: "Ana takes two umbrellas. The rule allows only one.",
      },
    }],
  };
  expect(await response.json()).toEqual(progress);
  expect((await openGame(guest)).progress).toEqual(progress);
  expect((await openGame()).progress).toEqual({ triesLeft: 3, history: [] });
});

test("a lost reply costs no extra try, even for a deliberate repeat of the same rule", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  const first = { submissionId: randomUUID(), rule };
  const repeat = { submissionId: randomUUID(), rule };

  await play(gameId, guest, first);
  const recovered = await (await play(gameId, guest, first)).json();
  expect(recovered).toMatchObject({ triesLeft: 2, history: [{ score: 7, rule }] });

  await play(gameId, guest, repeat);
  const twice = await (await play(gameId, guest, repeat)).json();
  expect(twice).toEqual({ triesLeft: 1, history: [recovered.history[0], recovered.history[0]] });
  expect((await openGame(guest)).progress).toEqual(twice);
});

test("a submission ID cannot change rules or recover a different guest's score", async () => {
  const { gameId } = await openGame();
  const guest = randomUUID();
  const other = randomUUID();
  const action = { submissionId: randomUUID(), rule };
  const first = await (await play(gameId, guest, action)).json();
  expect((await play(gameId, guest, { ...action, rule: practice.winning.rule })).status).toBe(409);
  const conflict = await play(gameId, other, action);
  expect(conflict.status).toBe(409);
  expect(await conflict.json()).toEqual({ error: expect.any(String) });
  expect((await openGame(guest)).progress).toEqual(first);
  expect((await openGame(other)).progress).toEqual({ triesLeft: 3, history: [] });
});

// Vary the fixed reader's answer without changing the sealed cases or consulting a model.
async function setExamples(examples: typeof practice.examples) {
  await transaction((db) => db.query("update puzzles set pack = $1 where id = $2", [
    { ...practice, examples }, practice.id,
  ]));
}

test("another guest's submission ID cannot establish a judgment for new wording", async ({ onTestFinished }) => {
  const { gameId } = await openGame();
  const submissionId = randomUUID();
  expect((await play(gameId, randomUUID(), { submissionId, rule })).status).toBe(200);

  const wording = "Take no more than one umbrella. Never sell it or give it away.";
  const [five, seven] = practice.examples;
  onTestFinished(() => setExamples(practice.examples));
  await setExamples([{ ...five, rule: wording }]);
  const other = randomUUID();
  expect((await play(gameId, other, { submissionId, rule: wording })).status).toBe(409);
  await setExamples([{ ...seven, rule: wording }]);
  const accepted = await (await submit(gameId, wording, other)).json();
  expect(accepted).toMatchObject({ triesLeft: 2, history: [{ score: 7, rule: wording }] });
});

test("simultaneous guests share the first ten verdicts but keep separate histories", async ({ onTestFinished }) => {
  const { gameId } = await openGame();
  const alex = randomUUID();
  const bea = randomUUID();
  const wording = "Take at most one umbrella. Never give or sell it.";
  const [five, seven] = practice.examples;
  onTestFinished(() => setExamples(practice.examples));
  await setExamples([{ ...seven, rule: wording }]);

  const replies = await Promise.all([submit(gameId, wording, alex), submit(gameId, wording, bea)]);
  const first = await replies[0].json();
  expect(first).toMatchObject({ triesLeft: 2, history: [{ score: 7, rule: wording }] });
  expect(await replies[1].json()).toEqual(first);

  // A fresh reading would now score 5. Only a paraphrase should get that reading.
  const paraphrase = "Take one umbrella at most. Never sell it or give it away.";
  await setExamples([{ ...five, rule: wording }, { ...seven, rule: paraphrase, judgment: five.judgment }]);
  const repeat = await (await submit(gameId, wording, alex)).json();
  expect(repeat).toEqual({ triesLeft: 1, history: [first.history[0], first.history[0]] });
  expect((await openGame(bea)).progress).toEqual(first);

  const finish = { confirmGiveUp: true };
  const a = await (await play(gameId, alex, finish)).json();
  const b = await (await play(gameId, bea, finish)).json();
  expect(a.finish.cases).toHaveLength(10);
  expect(b.finish.cases).toEqual(a.finish.cases);
  const fresh = await (await submit(gameId, paraphrase)).json();
  expect(fresh.history).toMatchObject([{ score: 5, rule: paraphrase }]);
});

test("guests who submit new wording together both score", async ({ onTestFinished }) => {
  const { gameId } = await openGame();
  const wordings = Array.from({ length: 10 }, (_, round) => `Take at most ${round + 1} umbrellas. Never give or sell them.`);
  onTestFinished(() => setExamples(practice.examples));
  await setExamples(wordings.map((rule) => ({ ...practice.examples[1], rule })));
  // The first round only opens a second connection. Later rounds truly collide.
  for (const wording of wordings) {
    const replies = await Promise.all([submit(gameId, wording), submit(gameId, wording)]);
    expect(replies.map(({ status }) => status)).toEqual([200, 200]);
    const [first, second] = await Promise.all(replies.map((reply) => reply.json()));
    expect(first).toMatchObject({ triesLeft: 2, history: [{ score: 7, rule: wording }] });
    expect(second).toEqual(first);
  }
});

test("a different judge version or Pacific date needs a fresh reading", async ({ onTestFinished }) => {
  vi.setSystemTime(new Date("2026-07-05T06:59:59Z"));
  onTestFinished(async () => {
    vi.useRealTimers();
    await setExamples(practice.examples);
  });
  const { gameId } = await openGame();
  const [five, seven, nine] = practice.examples;
  await setExamples([seven]);
  expect((await (await submit(gameId, rule)).json()).history).toMatchObject([{ score: 7 }]);

  // Change only the version in this fixture. Play pins one version for the entire day.
  await transaction((db) => db.query("update daily_games set judge_version = 'fixed-v2' where id = $1", [gameId]));
  await setExamples([{ ...five, rule }]);
  expect((await (await submit(gameId, rule)).json()).history).toMatchObject([{ score: 5 }]);

  vi.setSystemTime(new Date("2026-07-05T07:00:00Z"));
  const tomorrow = await openGame();
  await setExamples([{ ...nine, rule }]);
  expect((await (await submit(tomorrow.gameId, rule)).json()).history).toMatchObject([{ score: 9 }]);
});

test("nine verdicts spend no try and leave the next guest free to get a complete judgment", async ({ onTestFinished }) => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  const wording = "Never sell or give away an umbrella. Take only one.";
  const seven = { ...practice.examples[1], rule: wording };
  const action = { submissionId: randomUUID(), rule: wording };
  const before = await (await submit(gameId, practice.examples[0].rule, guest)).json();
  onTestFinished(() => setExamples(practice.examples));
  await setExamples([{ ...seven, judgment: { verdicts: seven.judgment.verdicts.slice(0, 9) } }]);
  expect((await play(gameId, guest, action)).status).toBe(503);
  expect((await openGame(guest)).progress).toEqual(before);

  await setExamples([seven]);
  const other = await (await submit(gameId, wording)).json();
  expect(other).toMatchObject({ triesLeft: 2, history: [{ score: 7 }] });
  await setExamples([]);
  const retry = await (await play(gameId, guest, action)).json();
  expect(retry).toEqual({ triesLeft: 1, history: [...before.history, ...other.history] });
});

test("allowing everything then banning everything exposes only two cases across both tries", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  const allow = "Take as many umbrellas as you like.";
  const ban = "Never take an umbrella.";
  const first = {
    rule: allow, score: 5, bannedInError: null,
    allowedInError: {
      situation: "Mia takes an umbrella and keeps it at home for good.",
      reason: "The rule lets Mia take umbrellas and never asks for them back.",
    },
  };
  expect(await (await submit(gameId, allow, guest)).json()).toEqual({ triesLeft: 2, history: [first] });
  const second = {
    rule: ban, score: 5, allowedInError: null,
    bannedInError: {
      situation: "Ben takes one umbrella in the rain and brings it back the next morning.",
      reason: "Ben takes an umbrella, which the rule forbids even in the rain.",
    },
  };
  const progress = { triesLeft: 1, history: [first, second] };
  expect(await (await submit(gameId, ban, guest)).json()).toEqual(progress);
  expect((await openGame(guest)).progress).toEqual(progress);
});

test("a tie shows the cases for the first rule to earn the best score", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  await submit(gameId, "Take as many umbrellas as you like.", guest);
  await submit(gameId, "Never take an umbrella.", guest);
  const result = await (await play(gameId, guest, { confirmGiveUp: true })).json();
  expect(result.history).toMatchObject([{ score: 5 }, { score: 5 }]);
  expect(result.finish).toMatchObject({
    bestIndex: 0,
    cases: practice.cases.map(({ situation }) => ({ situation, verdict: "allowed" })),
  });
});

test("bypassing the editor cannot submit a banned, unsafe or over-limit rule", async () => {
  const { gameId } = await openGame();
  for (const invalid of ["", "BORROW/it", "returning", "go ".repeat(16), "a".repeat(121), "go\u0000", "<b>go</b>"]) {
    const response = await submit(gameId, invalid);
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
  }
  const limit = "Take < 2 complimentary umbrellas exclusively when > 3 remain available. Replace each umbrella promptly before nightfall.";
  for (const valid of [limit, rule + " ", "Take a brolly."]) {
    const response = await submit(gameId, valid);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "No fixed reading matches this wording. No try used." });
  }
});

test("only a small same-origin JSON request can spend a try", async () => {
  const { gameId } = await openGame();
  const submission = { gameId, submissionId: randomUUID(), rule };
  const body = JSON.stringify(submission);
  const post = (text: string, headers = {}) => POST(new NextRequest(`${origin}/api/tries`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: `airtight-guest=${randomUUID()}`, ...headers },
    body: text,
  }));
  expect((await post(body, { origin: "https://other.example" })).status).toBe(403);
  expect((await post(body, { "content-type": "text/plain" })).status).toBe(415);
  expect((await post(body.padEnd(4096))).status).toBe(413);
  expect((await post(body, { cookie: "" })).status).toBe(400);
  expect((await post(body, { cookie: "airtight-guest=invalid" })).status).toBe(400);
  expect((await post(JSON.stringify({ ...submission, score: 10 }))).status).toBe(400);
  expect((await post(JSON.stringify({ gameId, rule }))).status).toBe(400);
  expect((await post(JSON.stringify({ ...submission, submissionId: "invalid" }))).status).toBe(400);
  for (const malformed of ["", "{", "null", "{}", '{"rule":4}', '{"gameId":"yesterday","rule":"eat"}']) {
    expect((await post(malformed)).status).toBe(400);
  }
});

test("a repeated puzzle gets a fresh game at Pacific midnight and refuses the stale page", async () => {
  try {
    vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
    const guest = randomUUID();
    const previous = await openGame(guest);
    const action = { submissionId: randomUUID(), rule };
    expect((await play(previous.gameId, guest, action)).status).toBe(200);
    vi.setSystemTime(new Date("2026-07-02T07:00:00Z"));
    expect((await play(previous.gameId, guest, action)).status).toBe(409);
    const today = await openGame(guest);
    expect(today.gameId).not.toBe(previous.gameId);
    expect(today.title).toBe(previous.title);
    expect((await submit(previous.gameId, rule, guest)).status).toBe(409);
    expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
  } finally {
    vi.useRealTimers();
  }
});

test("another guest can score the same rule and only complete scores spend their three tries", async () => {
  const { gameId } = await openGame();
  const first = randomUUID();
  const second = randomUUID();
  expect((await submit(gameId, rule, first)).status).toBe(200);
  expect((await submit(gameId, rule, second)).status).toBe(200);
  expect((await submit(gameId, "Not a fixed rule.", second)).status).toBe(422);
  expect((await submit(gameId, "Borrow it.", second)).status).toBe(400);
  expect((await submit(gameId, "Take as many umbrellas as you like.", second)).status).toBe(200);
  const last = await submit(gameId, "Take only one umbrella. Bring it back by the next evening.", second);
  expect(last.status).toBe(200);
  expect((await submit(gameId, rule, second)).status).toBe(409);
  const { progress } = await openGame(second);
  expect(progress.history.map((entry) => entry.score)).toEqual([7, 5, 9]);
  expect(progress.triesLeft).toBe(0);
  const other = await openGame(first);
  expect(other.progress.triesLeft).toBe(2);
});

test("two submissions and a surrender competing for the last try persist only one finish", async () => {
  const { gameId } = await openGame();
  const [five, seven, nine, ban] = practice.examples;
  for (const i of [0, 1, 2]) {
    const actions = [
      { submissionId: randomUUID(), rule: nine.rule },
      { submissionId: randomUUID(), rule: ban.rule },
      { confirmGiveUp: true },
    ];
    const guest = randomUUID();
    await submit(gameId, five.rule, guest);
    await submit(gameId, seven.rule, guest);
    const attempts = actions.slice(i).concat(actions.slice(0, i));
    const replies = await Promise.all(attempts.map((action) => play(gameId, guest, action)));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    const winner = replies.findIndex((reply) => reply.ok);
    const lastRule = attempts[winner].rule;
    const result = await replies[winner].json();
    const history = [{ rule: five.rule, score: 5 }, { rule: seven.rule, score: 7 }];
    if (lastRule) history.push({ rule: lastRule, score: lastRule === nine.rule ? 9 : 5 });
    expect(result).toMatchObject({ triesLeft: 0, history, finish: { bestIndex: lastRule === nine.rule ? 2 : 1 } });
    expect((await submit(gameId, rule, guest)).status).toBe(409);
    expect((await openGame(guest)).progress).toEqual(result);
  }
});

test("a perfect score reveals ten matches and a later loophole cannot change the result", async () => {
  const guest = randomUUID();
  const game = await openGame(guest);
  expect(game.progress.history).toEqual([]);
  const result = await (await submit(game.gameId, practice.winning.rule, guest)).json();
  expect(result).toMatchObject({
    triesLeft: 0, history: [{ score: 10 }], finish: { bestIndex: 0 },
  });
  expect(result.finish.cases).toMatchObject(practice.cases.map(({ situation, target }) => ({
    situation, target, verdict: target,
  })));
  expect((await submit(game.gameId, "Bring back a broken umbrella.", guest)).status).toBe(409);
  expect((await openGame(guest)).progress).toEqual(result);
});

test("5, 9, 7 finishes on the second rule and restores all ten of its verdicts", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  const [five, seven, nine] = practice.examples;
  await submit(gameId, five.rule, guest);
  await submit(gameId, nine.rule, guest);
  const result = await (await submit(gameId, seven.rule, guest)).json();
  expect(result).toMatchObject({
    triesLeft: 0,
    history: [{ score: 5 }, { score: 9, rule: nine.rule }, { score: 7 }],
    finish: { bestIndex: 1 },
  });
  const readings = new Map(nine.judgment.verdicts.map(({ caseId, ...reading }) => [caseId, reading]));
  expect(result.finish.cases).toEqual(practice.cases.map(({ id, situation, target }) => ({
    situation, target, ...readings.get(id),
  })));
  expect(JSON.stringify(result)).not.toContain(practice.winning.rule);
  expect((await submit(gameId, practice.winning.rule, guest)).status).toBe(409);
  expect((await openGame(guest)).progress).toEqual(result);
});

test("giving up requires a score and explicit confirmation, then keeps the best of 6 and 8", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  const confirm = { confirmGiveUp: true };
  expect((await play(gameId, guest, confirm)).status).toBe(409);

  const six = "Take up to two umbrellas.";
  const eight = "Take up to two umbrellas. Never sell them or give them away.";
  const first = await (await submit(gameId, six, guest)).json();
  expect(first).toMatchObject({ triesLeft: 2, history: [{ score: 6 }] });
  expect(first.finish).toBeUndefined();
  for (const invalid of [{}, { confirmGiveUp: false }, { confirmGiveUp: "true" }, { ...confirm, rule }]) {
    expect((await play(gameId, guest, invalid)).status).toBe(400);
  }
  expect((await openGame(guest)).progress).toEqual(first);
  const second = await (await submit(gameId, eight, guest)).json();
  expect(second).toMatchObject({ triesLeft: 1, history: [{ score: 6 }, { score: 8 }] });
  expect(second.finish).toBeUndefined();

  const result = await (await play(gameId, guest, confirm)).json();
  expect(result).toMatchObject({ triesLeft: 0, history: second.history, finish: { bestIndex: 1 } });
  expect(result.finish.cases).toHaveLength(10);
  expect(JSON.stringify(result)).not.toContain(practice.winning.rule);
  expect((await submit(gameId, rule, guest)).status).toBe(409);
  expect((await openGame(guest)).progress).toEqual(result);
});

test("only a finished guest can request the verified example for this daily game", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  const reveal = { revealExample: true };
  expect((await play(gameId, guest, reveal)).status).toBe(409);
  await submit(gameId, rule, guest);
  expect((await play(gameId, guest, reveal)).status).toBe(409);
  const progress = await (await play(gameId, guest, { confirmGiveUp: true })).json();
  expect(progress.finish.cases).toHaveLength(10);
  expect((await play(gameId, randomUUID(), reveal)).status).toBe(409);
  const response = await play(gameId, guest, reveal);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ rule: practice.winning.rule });
  expect((await openGame(guest)).progress).toEqual(progress);
  expect((await play(randomUUID(), guest, reveal)).status).toBe(409);
});

test("demo and play keep using today's puzzle from Postgres after the source file is gone", async () => {
  const game = await openGame();
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", "unavailable.json");
  try {
    const response = await demo(new Request(`${origin}/api/demo`, {
      method: "POST", body: JSON.stringify({ exampleId: "b" }),
    }));
    expect(await response.json()).toMatchObject({ score: 7 });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect((await openGame()).gameId).toEqual(game.gameId);
    expect((await submit(game.gameId, rule)).status).toBe(200);
  } finally {
    vi.unstubAllEnvs();
  }
});
