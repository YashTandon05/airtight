import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import practice from "../../puzzles/practice-umbrellas.json" with { type: "json" };
import { visit } from "../../tests/visit.ts";
import { puzzleSchema } from "../game/puzzle.ts";
import { createReadingServer } from "./server.ts";

const puzzle = puzzleSchema.parse(practice);
const ruleSet = {
  puzzleId: puzzle.id,
  rules: [
    { id: "r01", rule: "Bring umbrellas back dry.", covers: "Private reason one" },
    { id: "r02", rule: puzzle.winning.rule, covers: "Private reason two" },
  ],
  pairs: [["r01", "r02"] as [string, string]],
};

let folder: string;
let stop: () => Promise<unknown>;

beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "readings-"))));
afterEach(async () => {
  await stop();
  rmSync(folder, { recursive: true });
});

async function open() {
  const server = createReadingServer({ puzzle, ruleSet, file: join(folder, "new", "reader-1.json"), reader: "reader-1", seenBefore: "Nothing" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  stop = () => new Promise((resolve) => server.close(resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    origin,
    get: (path: string) => fetch(origin + path),
    save: (body: string) => fetch(`${origin}/decisions`, { method: "PUT", body }),
  };
}

test("the reader gets the setting, situations and exact rules, without the goal, targets or fixed judgments", async () => {
  const { get } = await open();
  const sheet = await (await get("/sheet")).json();
  expect(Object.keys(sheet).toSorted()).toEqual(["cases", "decisions", "pairs", "rules", "setting"]);
  expect(sheet.setting).toBe("A café keeps six spare umbrellas by the door. Anyone caught in the rain can use one.");
  expect(sheet.cases).toHaveLength(10);
  expect(sheet.cases[0]).toEqual({ id: "u01", situation: "Mia takes an umbrella and keeps it at home for good." });
  expect(sheet.rules).toEqual([
    { id: "r01", rule: "Bring umbrellas back dry." },
    { id: "r02", rule: "Take up to two umbrellas. Bring back every umbrella you take by the next evening." },
  ]);
  expect(sheet.decisions).toEqual({ verdicts: [], pairs: [] });
});

test("saved decisions come back after closing and reopening the page's server", async () => {
  const decisions = {
    verdicts: [
      { ruleId: "r01", caseId: "u01", verdict: "banned" },
      { ruleId: "r01", caseId: "u02", verdict: "allowed", unsure: true, note: "Was it wet?" },
    ],
    pairs: [{ ruleIds: ["r01", "r02"], sameMeaning: false }],
  };
  expect((await (await open()).save(JSON.stringify(decisions))).status).toBe(204);
  await stop();
  const sheet = await (await (await open()).get("/sheet")).json();
  expect(sheet.decisions).toEqual(decisions);
});

test("the saved record says who read, what they had seen and that it is development evidence", async () => {
  const { save } = await open();
  await save(JSON.stringify({ verdicts: [], pairs: [] }));
  expect(JSON.parse(readFileSync(join(folder, "new", "reader-1.json"), "utf8"))).toMatchObject({
    puzzleId: puzzle.id,
    reader: "reader-1",
    stage: "development",
    seenBefore: "Nothing",
  });
});

test.each(["", "{}", '{"verdicts":[{"ruleId":"r01","caseId":"u01","verdict":"maybe"}],"pairs":[]}'])(
  "the invalid save %j is refused and keeps earlier decisions",
  async (body) => {
    const { get, save } = await open();
    const earlier = { verdicts: [{ ruleId: "r01", caseId: "u01", verdict: "banned" }], pairs: [] };
    await save(JSON.stringify(earlier));
    expect((await save(body)).status).toBe(400);
    expect((await (await get("/sheet")).json()).decisions).toEqual(earlier);
  },
);

test("the home page is HTML", async () => {
  const { get } = await open();
  const home = await get("/");
  expect(home.headers.get("content-type")).toBe("text/html; charset=utf-8");
  const html = await home.text();
  expect(html).toContain("Go by its words, not what you think its writer was after.");
  expect(html).not.toContain("include");
});

test("no other file is served", async () => {
  const { get } = await open();
  expect((await get("/private/puzzles/office-fridge.json")).status).toBe(404);
});

test("a save that fails says so, and the page keeps working", async () => {
  const { get, save } = await open();
  const printed = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => printed.mockRestore());
  const decisions = { verdicts: [{ ruleId: "r01", caseId: "u01", verdict: "banned" }], pairs: [] };
  writeFileSync(join(folder, "new"), ""); // A file where the readings folder should go.
  expect((await save(JSON.stringify(decisions))).status).toBe(500);
  expect(printed).toHaveBeenCalledOnce();
  rmSync(join(folder, "new"));
  expect((await save(JSON.stringify(decisions))).status).toBe(204);
  expect((await (await get("/sheet")).json()).decisions).toEqual(decisions);
});

test("a website that points its own address at this computer can't read the sheet or save decisions", async () => {
  const { origin, get } = await open();
  const { port } = new URL(origin);
  const decisions = '{"verdicts":[{"ruleId":"r01","caseId":"u01","verdict":"banned"}],"pairs":[]}';
  expect(await visit(`${origin}/sheet`, `rebound.example:${port}`)).toBe(403);
  expect(await visit(`${origin}/decisions`, `rebound.example:${port}`, "PUT", decisions)).toBe(403);
  expect((await (await get("/sheet")).json()).decisions).toEqual({ verdicts: [], pairs: [] });
  expect(await visit(`${origin}/decisions`, `localhost:${port}`, "PUT", decisions)).toBe(204);
});

test("the reader's browser is told to keep no copy of the rules", async () => {
  expect((await (await open()).get("/sheet")).headers.get("cache-control")).toBe("no-store");
});
