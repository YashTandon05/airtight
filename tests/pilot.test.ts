import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { playPilot } from "../scripts/pilot.ts";
import { budgetLeft } from "../src/server/spending.ts";
import "./database.ts";
import { startLiveSite } from "./live-site.ts";

// Rehearses the hosted checks on the deployed files, with real Postgres and simulated OpenAI replies.

let chrome: Browser;
beforeAll(async () => void (chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 })), 90_000);
afterAll(() => chrome?.close(), 30_000);

test.runIf(process.env.TEST_DATABASE_URL)("two browsers play every part of the pilot's check, for three paid calls and no words in the logs", async () => {
  const live = await startLiveSite();
  const { scores, words, networks } = await playPilot(chrome, live.origin);
  expect(scores).toEqual({ alex: [7, 7, 7], bea: [7, 7] }); // What the simulated judge gives any new rule.
  expect(await budgetLeft("play")).toBe(15_000_000 - 3 * 4400);
  expect(words.filter(live.wasLogged)).toEqual([]);
  expect(networks).toBe(3); // Nothing in front of this site replaces the address that a visitor makes up. Vercel does.
}, 60_000);
