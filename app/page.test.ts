import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { guestCookie } from "../src/server/guest.ts";
import { budgetLeft } from "../src/server/spending.ts";
import { pick, play, submit } from "../tests/play.ts";
import { openPaidGame, runOut, simulateJudge } from "../tests/simulated-judge.ts";
import { usePracticeSubject } from "../tests/practice-subject.ts";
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

let judge: Awaited<ReturnType<typeof simulateJudge>>;
beforeEach(async () => void (judge = await simulateJudge()));

test.runIf(process.env.TEST_DATABASE_URL)("the notice before submission follows the day's judge, even after a key change", async () => {
  try {
    vi.setSystemTime(new Date("2026-07-05T06:59:59Z"));
    const guest = randomUUID();
    expect((await openPage(guest)).text).toContain("fixed readings");
    vi.stubEnv("OPENAI_API_KEY", "only-on-the-server");
    expect((await openPage(guest)).text).toContain("fixed readings");

    vi.setSystemTime(new Date("2026-07-05T07:00:00Z"));
    const { html, text } = await openPage(guest);
    expect(text).toContain("OpenAI reads your rule");
    expect(text).toContain("Leave out personal details");
    expect(text).toContain("only if you send an “I disagree” report");
    expect(html).toContain('href="https://developers.openai.com/api/docs/guides/your-data"');
    expect(text.indexOf("OpenAI")).toBeLessThan(text.indexOf("Submit rule"));
    expect(html).not.toContain("only-on-the-server");
    expect(text).not.toContain("fixed readings");
    for (const { situation } of practice.cases) expect(text).not.toContain(situation);

    vi.stubEnv("OPENAI_API_KEY", "");
    expect((await openPage(guest)).text).toContain("OpenAI reads your rule");
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
});

test("a new puzzle with a familiar title gets the neutral illustration until its own is ready", async () => {
  usePracticeSubject(practice.title);
  const { html } = await openPage(randomUUID());
  expect(html.match(/<img [^>]*alt="([^"]*)"/)?.[1]).toContain("sealed envelope");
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
  await runOut();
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
  await runOut();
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
  try {
    const guest = randomUUID();
    vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
    const first = await openPaidGame();
    await submit(first.gameId, eight, guest);
    await runOut();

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

    const replies = await Promise.all(practice.examples.map(({ id }) => pick(returned.gameId, { exampleId: id })));
    const scores = await Promise.all(replies.map(async (reply) => (await reply.json()).score));
    expect(scores).toEqual([5, 7, 9, 5, 6, 8]);
    expect((await pick(first.gameId, { exampleId: "b" })).status).toBe(409);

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
