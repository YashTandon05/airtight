import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { findSecrets } from "../scripts/puzzle-secrets.ts";
import { puzzleSchema } from "../src/game/puzzle.ts";
import { PRACTICE_PUZZLE, PRIVATE_PUZZLE } from "../src/server/load-puzzle.ts";

// Runs against the output of `next build`. The private puzzle is also checked
// on a machine that has it. Assertions compare
// labels and never raw text, so a failure can't print private wording.
const files = [PRACTICE_PUZZLE, PRIVATE_PUZZLE].filter((file) => existsSync(file));

describe.concurrent.each(files)("the production build serving %s", (file) => {
  const puzzle = puzzleSchema.parse(JSON.parse(readFileSync(file, "utf8")));

  let server: ChildProcess;
  let origin: string;
  let page: string;

  beforeAll(async () => {
    const port = await freePort();
    origin = `http://127.0.0.1:${port}`;
    // Only what Node needs to run, so a provider key can't be in use.
    const { PATH, SystemRoot } = process.env;
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
      env: { PATH, SystemRoot, NODE_ENV: "production", AIRTIGHT_PUZZLE_FILE: file },
      stdio: "ignore",
    });
    page = await pageOnceReady(origin);
  }, 30_000);
  afterAll(() => void server?.kill());

  test("shows the setting, goal, banned forms and a labeled demo", () => {
    const { setting, goal, bannedForms, examples } = puzzle;
    const html = page.replaceAll("&#x27;", "'");
    expect({
      demoLabel: html.includes(">Demo</h2>"),
      setting: html.includes(setting),
      goal: html.includes(goal),
      missingBannedForms: bannedForms.filter((form) => !html.includes(`<li>${form}</li>`)).length,
      missingExamples: examples.filter(({ rule }) => !html.includes(rule)).map(({ id }) => id),
    }).toEqual({ demoLabel: true, setting: true, goal: true, missingBannedForms: 0, missingExamples: [] });
  });

  test("keeps cases, reasons and the winning rule out of the page and client assets", () => {
    expect(clientText().flatMap((text) => findSecrets(puzzle, text))).toEqual([]);
  });

  test("keeps case IDs, and so any targets keyed by them, out of the page and client assets", () => {
    const found = puzzle.cases.filter(({ id }) => clientText().some((text) => new RegExp(`["']${id}\\\\?["']`).test(text)));
    expect(found.map(({ id }) => id)).toEqual([]);
  });

  test("an example's score reveals only the case it names in each direction", async () => {
    for (const { id } of puzzle.examples) {
      const body = await (await choose(id)).text();
      const { allowedInError, bannedInError } = JSON.parse(body);
      const named = puzzle.cases.filter(({ situation }) => [allowedInError?.situation, bannedInError?.situation].includes(situation));
      const secrets = findSecrets(puzzle, body).filter((secret) => !secret.startsWith("reason "));
      expect(secrets).toEqual(named.map((sealed) => `case ${sealed.id}`));
    }
  });

  test("choosing an example starts no game in the browser", async () => {
    const response = await choose(puzzle.examples[0].id);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  function choose(exampleId: string) {
    return fetch(`${origin}/api/demo`, { method: "POST", body: JSON.stringify({ exampleId }) });
  }

  function clientText() {
    const assets = readdirSync(".next/static", { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    if (assets.length === 0) throw new Error("No client assets to check");
    return [page, ...assets.map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))];
  }
});

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function pageOnceReady(origin: string) {
  for (;;) {
    const response = await fetch(origin).catch(() => undefined);
    if (response) return response.text();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
