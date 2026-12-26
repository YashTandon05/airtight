import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import { openGame } from "../../../src/server/game.ts";
import { POST as demo } from "../demo/route.ts";
import { POST } from "./route.ts";

const origin = "http://localhost";
const rule = "Take only one umbrella. Never give or sell it to anyone.";

function submit(gameId: string, wording: string, cookie = "") {
  return POST(new NextRequest(`${origin}/api/tries`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie },
    body: JSON.stringify({ gameId, rule: wording }),
  }));
}

test("a guest scores 7, resumes with two tries and gets only one miss each way", async () => {
  const game = await openGame();
  expect(game.progress).toEqual({ triesLeft: 3, history: [] });
  const response = await submit(game.gameId, rule);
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
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toMatch(/HttpOnly/i);
  const guest = cookie.split(";")[0].split("=")[1];
  expect((await openGame(guest)).progress).toEqual(progress);
  expect((await openGame()).progress).toEqual({ triesLeft: 3, history: [] });
});

test("bypassing the editor cannot submit a banned, unsafe or over-limit rule", async () => {
  const { gameId } = await openGame();
  for (const invalid of ["", "BORROW/it", "returning", "go ".repeat(16), "a".repeat(121), "go\u0000", "<b>go</b>"]) {
    const response = await submit(gameId, invalid);
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
  }
  const limit = "one ".repeat(14) + "a".repeat(64);
  for (const valid of [limit, rule + " ", "Take a brolly."]) {
    const response = await submit(gameId, valid);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "No fixed reading matches this wording. No try used." });
  }
});

test("only a small same-origin JSON request can spend a try", async () => {
  const { gameId } = await openGame();
  const body = JSON.stringify({ gameId, rule: "Take as many umbrellas as you like." });
  const post = (text: string, headers = {}) => POST(new NextRequest(`${origin}/api/tries`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body: text,
  }));
  expect((await post(body, { origin: "https://other.example" })).status).toBe(403);
  expect((await post(body, { "content-type": "text/plain" })).status).toBe(415);
  expect((await post(body.padEnd(4096))).status).toBe(413);
  expect((await post(JSON.stringify({ gameId, rule, score: 10 }))).status).toBe(400);
  for (const malformed of ["", "{", "null", "{}", '{"rule":4}', '{"gameId":"yesterday","rule":"eat"}']) {
    expect((await post(malformed)).status).toBe(400);
  }
});

test("a repeated puzzle gets a fresh game at Pacific midnight and refuses the stale page", async () => {
  try {
    vi.setSystemTime(new Date("2026-07-02T06:59:59Z"));
    const previous = await openGame();
    const first = await submit(previous.gameId, rule);
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const guest = cookie.split("=")[1];
    vi.setSystemTime(new Date("2026-07-02T07:00:00Z"));
    expect((await submit(previous.gameId, rule, cookie)).status).toBe(409);
    const today = await openGame(guest);
    expect(today.gameId).not.toBe(previous.gameId);
    expect(today.title).toBe(previous.title);
    expect((await submit(previous.gameId, rule, cookie)).status).toBe(409);
    expect((await openGame(guest)).progress).toEqual({ triesLeft: 3, history: [] });
  } finally {
    vi.useRealTimers();
  }
});

test("another guest can score the same rule and only complete scores spend their three tries", async () => {
  const { gameId } = await openGame();
  const first = await submit(gameId, rule);
  const second = await submit(gameId, rule);
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  const cookie = second.headers.get("set-cookie")!.split(";")[0];
  expect((await submit(gameId, "Not a fixed rule.", cookie)).status).toBe(422);
  expect((await submit(gameId, "Borrow it.", cookie)).status).toBe(400);
  expect((await submit(gameId, "Take as many umbrellas as you like.", cookie)).status).toBe(200);
  const last = await submit(gameId, "Take only one umbrella. Bring it back by the next evening.", cookie);
  expect(last.status).toBe(200);
  expect((await submit(gameId, rule, cookie)).status).toBe(409);
  const { progress } = await openGame(cookie.split("=")[1]);
  expect(progress.history.map((entry) => entry.score)).toEqual([7, 5, 9]);
  expect(progress.triesLeft).toBe(0);
  const other = await openGame(first.headers.get("set-cookie")!.split(";")[0].split("=")[1]);
  expect(other.progress.triesLeft).toBe(2);
});

test("an invalid guest cookie opens a fresh game and a perfect score closes it", async () => {
  const game = await openGame("invalid");
  expect(game.progress.history).toEqual([]);
  const perfect = "Take up to two umbrellas. Bring back every umbrella you take by the next evening.";
  const response = await submit(game.gameId, perfect, "guest=invalid");
  expect(await response.json()).toMatchObject({ history: [{ score: 10 }] });
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  expect((await submit(game.gameId, rule, cookie)).status).toBe(409);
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
