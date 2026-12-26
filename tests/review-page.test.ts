import { randomUUID } from "node:crypto";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../src/server/game.ts";
import { PRACTICE_PUZZLE } from "../src/server/load-puzzle.ts";
import { play, submit } from "./play.ts";
import { openReview } from "./review.ts";

// Uses the page a reviewer opens, in the copy of Chrome you already have.
vi.stubEnv("DATABASE_URL", "");
vi.stubEnv("AIRTIGHT_PGDATA", "memory://");
vi.stubEnv("AIRTIGHT_PUZZLE_FILE", PRACTICE_PUZZLE);
vi.setConfig({ testTimeout: 60_000 });

const [mia, , ana] = practice.cases.map(({ situation }) => situation);
let chrome: Browser;
beforeAll(async () => void (chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 })), 90_000);
afterAll(() => chrome?.close(), 30_000);

test("an answer that can't be confirmed says so, and the page keeps working", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame();
  await submit(gameId, practice.examples[1].rule, guest);
  for (const situation of [mia, ana]) await play(gameId, guest, { disagree: 1, situation });

  const { origin, reports } = await openReview();
  const page = await chrome.newPage();
  await page.goto(origin);
  const says = (text: string) => page.getByText(text, { exact: true }).waitFor();
  const report = (situation: string) => page.locator("article", { hasText: situation });
  await says("2 reports to review, 0 reviewed, 0 judge errors.");
  expect(await page.locator("main").innerText()).not.toContain("never gives or sells it."); // The judge's reason about Mia.

  await page.route("**/reports", (route) => route.abort(), { times: 1 }); // The answer is saved, but the page can't load the result.
  await report(mia).getByText("Banned", { exact: true }).click();
  await says("Couldn’t confirm that change. Check that the review page is still running, then try again.");
  expect(await report(mia).getByLabel("Banned").isChecked()).toBe(false);
  await report(mia).getByText("Banned", { exact: true }).click();
  await report(mia).getByText("Judge error.", { exact: true }).waitFor();
  await report(ana).getByText("Banned", { exact: true }).click();
  await report(ana).getByText("Not an error.", { exact: true }).waitFor();
  await says("0 reports to review, 2 reviewed, 1 judge error.");

  await report(ana).getByRole("button", { name: "Clear answer" }).click();
  await says("1 report to review, 1 reviewed, 1 judge error.");
  expect(await report(ana).innerText()).not.toContain("Not an error.");
  page.on("dialog", (dialog) => dialog.accept());
  await report(mia).getByRole("button", { name: "Delete" }).click();
  await report(mia).waitFor({ state: "detached" });
  expect(await reports()).toMatchObject({ waiting: [{ situation: ana }], reviewed: [] });
});

test("a review page that can't load its reports says so", async () => {
  const page = await chrome.newPage();
  await page.route("**/reports", (route) => route.abort());
  await page.goto((await openReview()).origin);
  await page.getByText("Couldn’t load the reports. Check that the review page is still running, then refresh.", { exact: true }).waitFor();
});
