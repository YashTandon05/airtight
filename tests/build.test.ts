import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { puzzleSchema } from "../src/game/puzzle.ts";

// Runs against the output of `next build`. The private puzzle is also checked
// on a machine that has it. Failures name IDs only, so logs stay publishable.
const files = ["puzzles/practice-umbrellas.json", "private/puzzles/office-fridge.json"].filter((file) => existsSync(file));

describe.concurrent.each(files)("the production build serving %s", (file) => {
  const puzzle = puzzleSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const secrets = [
    ...puzzle.cases.map(({ id, situation }) => ({ id: `case ${id}`, text: situation })),
    ...[puzzle.winning, ...puzzle.examples].flatMap(({ answer }, i) =>
      (answer as { verdicts: { caseId: string; reason: string }[] }).verdicts.map(({ caseId, reason }) => ({
        id: `reason ${caseId} for ${i === 0 ? "the winning rule" : `example ${puzzle.examples[i - 1].id}`}`,
        text: reason,
      })),
    ),
    { id: "winning rule", text: puzzle.winning.rule },
  ];
  const secretsIn = (text: string) => secrets.filter((secret) => plain(text).includes(plain(secret.text))).map(({ id }) => id);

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
    const shown = ["Demo", setting, goal, ...bannedForms, ...examples.map(({ rule }) => rule)];
    expect(shown.filter((text) => !plain(page).includes(plain(text)))).toEqual([]);
  });

  test("keeps cases, reasons and the winning rule out of the page and client assets", () => {
    const assets = readdirSync(".next/static", { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    expect(assets.length).toBeGreaterThan(0);
    const leaks = assets.flatMap((entry) => secretsIn(readFileSync(join(entry.parentPath, entry.name), "utf8")));
    expect([...secretsIn(page), ...leaks]).toEqual([]);
  });

  test("keeps targets out of the page", () => {
    expect(page).not.toMatch(/target\\?":/);
  });

  test("reveals at most one case in each direction per example and starts no game", async () => {
    for (const { id } of puzzle.examples) {
      const response = await fetch(`${origin}/api/demo`, { method: "POST", body: JSON.stringify({ exampleId: id }) });
      const body = await response.text();
      const revealed = secretsIn(body);
      expect(response.status).toBe(200);
      expect(revealed.filter((secret) => secret.startsWith("case ")).length).toBeLessThanOrEqual(2);
      expect(revealed).not.toContain("winning rule");
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });
});

/** Letters and digits only, so HTML and JSON escaping can't hide a match. */
function plain(text: string) {
  return text.replace(/&#x27;|&quot;|&amp;|\\u[0-9a-f]{4}/gi, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}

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
