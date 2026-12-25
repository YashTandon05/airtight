import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { guestCookie } from "../src/server/guest.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft } from "../src/server/spending.ts";
import { play, submit } from "../tests/play.ts";
import { leaveInPlay, openPaidGame, simulateJudge } from "../tests/simulated-judge.ts";
import { POST as demo } from "./api/demo/route.ts";
import Page from "./page.tsx";

const browser = vi.hoisted(() => ({ guest: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === guestCookie ? { value: browser.guest } : undefined) }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));

const eight = practice.examples[5].rule;

/** What a guest sees on opening the page, as text without tags. */
async function openPage(guest: string) {
  browser.guest = guest;
  const html = renderToStaticMarkup(await Page()).replaceAll("&#x27;", "'");
  return { html, text: html.replaceAll(/<[^>]+>/g, " ").replaceAll(/\s+/g, " ") };
}

let judge: ReturnType<typeof simulateJudge>;
beforeEach(async () => {
  await transaction(async (db) => {
    await db.query("truncate daily_games, ledger, paid_calls, daily_calls cascade");
    await db.query("insert into ledger default values");
  });
  judge = simulateJudge();
});

test("while a reading is affordable, a new visitor gets the editor and the demo", async () => {
  await openPaidGame();
  const { html, text } = await openPage(randomUUID());
  expect(html).toContain("<textarea");
  expect(html).toContain(">Demo</h2>");
  expect(text).not.toContain("spent its budget");
  expect(text).not.toContain("Reveal a 10/10 example");
});

test("once a reading is unaffordable, a new visitor gets only the labeled demo", async () => {
  await openPaidGame();
  await leaveInPlay(49_999);
  const { html, text } = await openPage(randomUUID());
  expect(text).toContain("spent its budget");
  expect(html).toContain(">Demo</h2>");
  for (const { rule } of practice.examples) expect(text).toContain(rule);
  expect(text).toContain("Reveal a 10/10 example");
  expect(html).not.toContain("<textarea");
  expect(text).not.toContain("tries left");
  expect(text).not.toContain("Give up");
  expect(html).not.toContain(practice.winning.rule);
});

test("once a reading is unaffordable, a player keeps their score and tries and can give up", async () => {
  const guest = randomUUID();
  const { gameId } = await openPaidGame();
  await submit(gameId, eight, guest);
  await leaveInPlay(49_999);
  const { html, text } = await openPage(guest);
  expect(text).toContain("spent its budget");
  expect(text).toContain("8/10");
  expect(text).toContain("2 tries left");
  expect(text).toContain("Give up");
  expect(html).not.toContain(practice.winning.rule);

  await play(gameId, guest, { confirmGiveUp: true });
  const finished = await openPage(guest);
  expect(finished.text).toContain("Best score 8/10");
  expect(finished.text).not.toContain("spent its budget");
});

test("when a puzzle returns after the money ran out, its demo still works and nothing is paid for", async () => {
  const folder = mkdtempSync(join(tmpdir(), "airtight-"));
  const another = join(folder, "another.json");
  writeFileSync(another, JSON.stringify({ ...practice, id: `another ${practice.id}`, title: "Another puzzle" }));
  const replay = (gameId: string, exampleId: string) =>
    demo(new Request("http://localhost/api/demo", { method: "POST", body: JSON.stringify({ gameId, exampleId }) }));
  try {
    const guest = randomUUID();
    vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
    const first = await openPaidGame();
    await submit(first.gameId, eight, guest);
    await leaveInPlay(49_999);

    vi.stubEnv("AIRTIGHT_PUZZLE_FILE", another);
    vi.setSystemTime(new Date("2026-07-06T20:00:00Z"));
    await openPaidGame();
    expect((await openPage(guest)).text).toContain("Another puzzle");
    vi.unstubAllEnvs();

    vi.setSystemTime(new Date("2026-07-07T20:00:00Z"));
    const returned = await openPaidGame();
    expect(returned.gameId).not.toBe(first.gameId);
    const { html, text } = await openPage(guest);
    expect(text).toContain(practice.title);
    expect(text).toContain("spent its budget");
    expect(html).not.toContain("<textarea"); // The 8/10 belongs to the puzzle's first day.

    const replies = await Promise.all(practice.examples.map(({ id }) => replay(returned.gameId, id)));
    const scores = await Promise.all(replies.map(async (reply) => (await reply.json()).score));
    expect(scores).toEqual([5, 7, 9, 5, 6, 8]);
    expect((await replay(first.gameId, "b")).status).toBe(409);

    // The first day's reading of this rule isn't reused either.
    expect((await submit(returned.gameId, eight, guest)).status).toBe(503);
    expect(judge.sent).toHaveLength(1);
    expect(await budgetLeft("play")).toBe(49_999);
  } finally {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    rmSync(folder, { recursive: true });
  }
});
