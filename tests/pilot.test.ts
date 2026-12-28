import { execFile } from "node:child_process";
import { expect, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { findSecrets } from "../scripts/puzzle-secrets.ts";
import { puzzleSchema } from "../src/game/puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { budgetLeft } from "../src/server/spending.ts";
import "./database.ts";
import { startLiveSite } from "./live-site.ts";

// Rehearses the pilot on the deployed files, with real Postgres, Chrome and simulated OpenAI replies.

/** Runs `npm run check:pilot` against a site here. */
const checkPilot = (origin: string, ...args: string[]) => new Promise<{ code: unknown; stdout: string; stderr: string }>((resolve) => {
  const env = { ...process.env, PILOT_URL: origin };
  execFile(process.execPath, ["scripts/check-pilot.ts", ...args], { env }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
});

test.runIf(process.env.TEST_DATABASE_URL)("the hosted check plays with two guests, pays for three readings and says what's wrong with the judge and the host", async () => {
  const live = await startLiveSite();
  expect(await checkPilot(live.origin)).toMatchObject({ code: 0, stdout: expect.stringMatching(/\nPlan only\. No calls made\.\n$/), stderr: "" });
  expect(await budgetLeft("play")).toBe(15_000_000);

  const { code, stdout, stderr } = await checkPilot(live.origin, "--paid");
  // The simulated judge gives any new rule 7/10. Nothing in front of this site replaces the addresses that visitors make up, as Vercel would.
  expect(stderr).toBe([
    "The judge gave 7, 7, 7 and 7, 7 to rules that should all score 5.",
    "The host trusts a network address that a visitor makes up, so the daily limit stops nobody.\n",
  ].join("\n"));
  expect(code).toBe(1);
  expect(await budgetLeft("play")).toBe(15_000_000 - 3 * 4400);

  const { rows } = await transaction((db) => db.query<{ id: string }>("select guest_id::text as id from submissions union select id::text from shared_results"));
  expect(rows).toHaveLength(3); // Two guests and a link.
  const word = stdout.match(/Look for (\w+) in the host's logs/)![1];
  expect([word, ...rows.map(({ id }) => id)].filter(live.wasLogged)).toEqual([]);
  expect(findSecrets(puzzleSchema.parse(practice), live.logs())).toEqual([]);
}, 90_000);
