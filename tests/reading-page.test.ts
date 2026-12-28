import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import { createReadingServer } from "../src/readings/server.ts";

// Uses the page a reader opens, in the copy of Chrome you already have.
vi.setConfig({ testTimeout: 60_000 });

const puzzle = puzzleSchema.parse(practice);
const rules = ["Bring umbrellas back dry.", "Take one umbrella."].map((rule, i) => ({ id: `r0${i + 1}`, rule, covers: "" }));
let chrome: Browser;
beforeAll(async () => void (chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 })), 90_000);
afterAll(() => chrome?.close(), 30_000);

async function openReading() {
  const folder = mkdtempSync(join(tmpdir(), "reading-page-"));
  const file = join(folder, "reader-1.json");
  const server = createReadingServer({
    puzzle, ruleSet: { puzzleId: puzzle.id, rules, pairs: [["r01", "r02"]] },
    file, reader: "reader-1", seenBefore: "Nothing",
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const page = await chrome.newPage();
  onTestFinished(async () => {
    await page.close();
    await new Promise((resolve) => server.close(resolve));
    rmSync(folder, { recursive: true });
  });
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  return { page, saved: () => JSON.parse(readFileSync(file, "utf8")).verdicts.length };
}

const says = (page: Page, text: string) => page.getByRole("status").getByText(text, { exact: true }).waitFor();
const pick = (page: Page, question: number, answer: string) => page.locator("fieldset").nth(question).getByText(answer, { exact: true }).click();

test("answers are saved one by one, and one that fails to save is sent again with the next", async () => {
  const { page, saved } = await openReading();
  await says(page, "0 of 20 saved");
  await pick(page, 0, "Banned");
  await says(page, "1 of 20 saved");

  await page.route("**/decisions", (route) => route.abort(), { times: 1 });
  await pick(page, 1, "Allowed");
  await says(page, "Not saved. Check that the reading page is still running, then change any answer or page to retry.");
  await pick(page, 2, "Banned");
  await says(page, "3 of 20 saved");

  let release = () => {};
  const held = new Promise<void>((resolve) => void (release = resolve));
  await page.route("**/decisions", async (route) => {
    await held;
    await route.continue();
  }, { times: 1 });
  await pick(page, 3, "Banned");
  await pick(page, 4, "Allowed"); // Chosen while the answer before it is still being saved.
  release();
  await vi.waitFor(() => expect(saved()).toBe(5), 5_000);

  await page.reload();
  await says(page, "5 of 20 saved");
  for (const [question, answer] of ["Banned", "Allowed", "Banned", "Banned", "Allowed"].entries()) {
    expect(await page.locator("fieldset").nth(question).getByLabel(answer, { exact: true }).isChecked()).toBe(true);
  }
});

test("a reader is told when every answer is saved", async () => {
  const { page } = await openReading();
  for (const { rule } of rules) {
    await page.getByText(rule, { exact: true }).waitFor();
    for (const question of puzzle.cases.keys()) await pick(page, question, "Allowed");
    await page.getByRole("button", { name: "Next" }).click();
  }
  await says(page, "All 20 saved. 1 last question on the final page.");
  await pick(page, 0, "No, different");
  await says(page, "Everything is saved. You can close this page.");
  await page.reload();
  await says(page, "Everything is saved. You can close this page.");
});
