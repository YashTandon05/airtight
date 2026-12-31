import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import type { Puzzle } from "../src/game/puzzle.ts";
import { answerSchema, type Miss } from "../src/game/score.ts";
import { openGame } from "../src/server/game.ts";
import { guestCookie } from "../src/server/guest.ts";
import { loadPuzzle } from "../src/server/load-puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { savePuzzles } from "../src/server/rotation.ts";
import { budgetLeft } from "../src/server/spending.ts";
import { pick, play, submit } from "../tests/play.ts";
import { privatePuzzleFiles, standIns } from "../tests/puzzles.ts";
import { openPaidGame, runOut, simulateJudge } from "../tests/simulated-judge.ts";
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
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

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

const daily = privatePuzzleFiles.map((file) => loadPuzzle(file)).sort((a, b) => (a.id < b.id ? -1 : 1));

test.each([["public stand-in", standIns], ["private puzzle", daily]] as const)("every %s has a day of its own, and comes back as a new game", async (_, puzzles) => {
  await rotate(...puzzles);
  const guest = randomUUID();
  const played: { gameId: string; viewResult: string }[] = [];
  for (let day = 0; day < 2 * puzzles.length; day++) {
    vi.setSystemTime(Date.UTC(2026, 6, 4 + day, 19));
    const index = day % puzzles.length;
    const { cases, examples, winning } = puzzles[index];
    const letter = "abcde"[index];
    const todays = { title: letter, setting: letter, goal: letter, bannedForms: letter, demo: letter };
    const shows = async () => shown(puzzles, await openPage(guest));
    const fromToday = (count: number) => puzzles.map((_, i) => (i === index ? count : 0));

    // Nothing is left of the day this puzzle had before.
    expect(await shows()).toEqual({ ...todays, triesLeft: "3 tries left", best: undefined, cases: fromToday(0) });
    const { gameId } = await openGame(guest);
    const before = played[day - puzzles.length];
    if (before) {
      expect((await submit(before.gameId, winning.rule, guest)).status).toBe(409);
      expect((await pick(before.gameId, { exampleId: examples[0].id })).status).toBe(409);
      expect((await play(gameId, guest, { viewResult: before.viewResult })).status).toBe(404);
    }

    for (const { id, judgment } of examples) {
      const { score, allowedInError, bannedInError } = await (await pick(gameId, { exampleId: id })).json();
      expect({ id, score, feedback: labels(cases, [allowedInError, bannedInError]) }).toEqual({ id, ...earned(cases, judgment) });
    }

    const example = examples.find(({ judgment }) => earned(cases, judgment).feedback.every(Boolean))!;
    expect((await submit(gameId, example.rule, guest)).status).toBe(200);
    expect(await shows()).toEqual({ ...todays, triesLeft: "2 tries left", best: undefined, cases: fromToday(2) });
    expect((await submit(gameId, winning.rule, guest)).status).toBe(200);
    expect(await shows()).toEqual({ ...todays, triesLeft: undefined, best: "Best score 10/10", cases: fromToday(10) });
    const { resultId } = await (await play(gameId, guest, { share: 2 })).json();
    expect((await play(gameId, randomUUID(), { viewResult: resultId })).status).toBe(200);
    played.push({ gameId, viewResult: resultId });
  }
});

test("when a puzzle returns after the money ran out, its own demo still works and nothing is paid for", async () => {
  const [baskets, helmets] = standIns;
  await rotate(baskets, helmets);
  const guest = randomUUID();
  const rule = baskets.examples[5].rule;
  vi.setSystemTime(new Date("2026-07-05T20:00:00Z"));
  const first = await openPaidGame();
  await submit(first.gameId, rule, guest);
  await runOut();

  vi.setSystemTime(new Date("2026-07-06T20:00:00Z"));
  await openPaidGame();
  expect(shown(standIns, await openPage(guest))).toMatchObject({ title: "b", demo: "b" });

  vi.setSystemTime(new Date("2026-07-07T20:00:00Z"));
  const returned = await openPaidGame();
  expect(returned.gameId).not.toBe(first.gameId);
  const page = await openPage(guest);
  expect(shown(standIns, page)).toMatchObject({ title: "a", demo: "a", triesLeft: undefined });
  expect(page.text).toContain("spent its budget");
  expect(page.html).not.toContain("<textarea"); // The 8/10 belongs to the puzzle's first day.

  const replies = await Promise.all(baskets.examples.map(({ id }) => pick(returned.gameId, { exampleId: id })));
  const scores = await Promise.all(replies.map(async (reply) => (await reply.json()).score));
  expect(scores).toEqual([5, 7, 9, 5, 6, 8]);
  expect(await (await pick(returned.gameId, { perfect: true })).json()).toMatchObject({ rule: baskets.winning.rule, score: 10 });
  expect((await pick(first.gameId, { exampleId: "b" })).status).toBe(409);

  // The first day's reading of this rule isn't reused either.
  expect((await submit(returned.gameId, rule, guest)).status).toBe(503);
  expect(judge.sent).toHaveLength(1);
  expect(await budgetLeft("play")).toBe(49_999);
});

/** Saves these puzzles for the coming days, as a host would. */
async function rotate(...puzzles: Puzzle[]) {
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", undefined);
  await transaction(async (db) => {
    await db.query("truncate puzzles cascade");
    await savePuzzles(db, puzzles);
  });
}

/** Whose text is on a page, by letter, and how many cases of each puzzle. It repeats none of it, because some puzzles are private. */
function shown(puzzles: readonly Puzzle[], { html, text }: Awaited<ReturnType<typeof openPage>>) {
  const whose = (parts: (puzzle: Puzzle) => string[]) =>
    puzzles.map((puzzle, i) => (parts(puzzle).every((part) => html.includes(part)) ? "abcde"[i] : "")).join("");
  return {
    title: whose(({ title }) => [`<h1>${title}</h1>`]),
    setting: whose(({ setting }) => [setting]),
    goal: whose(({ goal }) => [goal]),
    bannedForms: whose(({ bannedForms }) => [bannedForms.map((form) => `<li>${form}</li>`).join("")]),
    demo: whose(({ examples }) => examples.map(({ rule }) => rule)),
    triesLeft: text.match(/\d (?:try|tries) left/)?.[0],
    best: text.match(/Best score \d+\/10/)?.[0],
    cases: puzzles.map(({ cases }) => cases.filter(({ situation }) => html.includes(situation)).length),
  };
}

/** The score and feedback a fixed judgment should earn, worked out from the puzzle's file. */
function earned(cases: Puzzle["cases"], judgment: unknown) {
  const { verdicts } = answerSchema.parse(judgment);
  const missed = cases.filter(({ id, target }) => verdicts.find(({ caseId }) => caseId === id)!.verdict !== target);
  const feedback = (["banned", "allowed"] as const).map((target) => missed.find((sealed) => sealed.target === target)?.id);
  return { score: 10 - missed.length, feedback };
}

/** The IDs of the cases that these misses are about. */
function labels(cases: Puzzle["cases"], misses: (Miss | null | undefined)[]) {
  return misses.map((miss) => miss && (cases.find(({ situation }) => situation === miss.situation)?.id ?? "another puzzle's case"));
}
