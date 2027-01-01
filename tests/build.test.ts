import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { findSecrets } from "../scripts/puzzle-secrets.ts";
import { loadPuzzle, PRACTICE_PUZZLE } from "../src/server/load-puzzle.ts";
import { privatePuzzleFiles } from "./puzzles.ts";
import { startSite } from "./site.ts";

// Runs against the output of `next build`. The private puzzles are also checked
// on a machine that has them. Assertions compare
// labels and never raw text, so a failure can't print private wording.
const files = [PRACTICE_PUZZLE, ...privatePuzzleFiles].map((file) => ({ name: basename(file), file }));

test("the files for a host include nothing private and no puzzle, not even the public one", () => {
  expect(["private", "puzzles"].filter((folder) => existsSync(join(".next/standalone", folder)))).toEqual([]);
});

describe.concurrent.each(files)("the production build serving $name", ({ file }) => {
  const puzzle = loadPuzzle(file);

  let origin: string;
  let stop: () => void;
  let page: string;
  let diagnostics = "";

  beforeAll(async () => {
    const capture = (text: string) => { diagnostics += text; };
    ({ origin, stop } = await startSite({ puzzleFile: file, captureDiagnostics: file === PRACTICE_PUZZLE ? capture : undefined }));
    page = await (await fetch(origin)).text();
  }, 30_000);
  afterAll(() => stop?.());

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

  test("the host serves an illustration of today's subject", async () => {
    const image = page.split("<script>")[0].match(/<img\b[^>]*>/)?.[0];
    const subject = file === PRACTICE_PUZZLE ? "umbrella" : new Map([
      ["office-fridge", "fridge"],
      ["bakery-line", "bakery"],
      ["mystery-series", "magnifying glass"],
      ["hotel-pool", "pool"],
      ["night-train", "train"],
    ]).get(puzzle.id);
    expect(subject && image?.match(/alt="([^"]*)"/)?.[1].includes(subject)).toBe(true);
    const source = image?.match(/\bsrc="([^"]+)"/)?.[1];
    if (!source) throw new Error("Missing illustration for this puzzle");
    const url = new URL(source.replaceAll("&amp;", "&"), origin);
    expect(url.origin).toBe(origin);
    const response = await fetch(url);
    expect(response.ok).toBe(true);
    expect(response.headers.get("content-type")).toMatch(/^image\//);
    expect(findSecrets(puzzle, await response.text())).toEqual([]);
  });

  test("keeps cases, reasons and the winning rule out of the page and client assets", () => {
    expect(clientText().flatMap((text) => findSecrets(puzzle, text))).toEqual([]);
  });

  test("opens today's editor with three tries and discloses fixed readings before play", () => {
    expect(page.includes("<textarea")).toBe(true);
    expect(page.includes("3 tries left")).toBe(true);
    expect(page.includes("fixed readings")).toBe(true);
    expect(page.includes("Give up")).toBe(false);
  });

  test("search engines can list the page, and only at its public address", () => {
    expect(page.includes("noindex")).toBe(false);
    expect(page.includes('<link rel="canonical" href="https://airtight.fyi"/>')).toBe(true);
    const site = page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? "{}";
    expect(JSON.parse(site)).toMatchObject({ "@type": "WebSite", name: "Airtight", alternateName: "airtight.fyi" });
  });

  test("a shared link comes with a picture that the host serves", async () => {
    const tag = (name: string) => page.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];
    expect(["og:title", "og:description", "og:image:alt"].filter((name) => !tag(name))).toEqual([]);
    expect([tag("og:url"), tag("og:site_name"), tag("twitter:card")]).toEqual(["https://airtight.fyi", "Airtight", "summary_large_image"]);
    expect([tag("og:image:width"), tag("og:image:height")]).toEqual(["1200", "630"]);
    const image = new URL(tag("og:image")!);
    expect(image.origin).toBe("https://airtight.fyi");
    const response = await fetch(origin + image.pathname + image.search);
    expect([response.status, response.headers.get("content-type")]).toEqual([200, "image/png"]);
  });

  test("search results and home screens get an icon that isn't an SVG", async () => {
    const icon = page.match(/<link rel="apple-touch-icon" href="([^"]+)"/)?.[1];
    const response = await fetch(new URL(icon!, origin));
    expect([response.status, response.headers.get("content-type")]).toEqual([200, "image/png"]);
  });

  test.runIf(file === PRACTICE_PUZZLE)("crawlers are let in and find the sitemap", async () => {
    const text = async (path: string) => (await fetch(origin + path)).text();
    expect(await text("/robots.txt")).toMatch(/^User-Agent: \*\nAllow: \/\n\nSitemap: https:\/\/airtight\.fyi\/sitemap\.xml\s*$/);
    expect((await text("/sitemap.xml")).match(/<loc>.*?<\/loc>/g)).toEqual(["<loc>https://airtight.fyi/</loc>"]);
  });

  test("behind a host that handles HTTPS, the guest cookie is secure and only the page's own address can submit", async () => {
    const proxied = { "x-forwarded-proto": "https" };
    const { headers } = await fetch(origin, { headers: proxied });
    expect(headers.get("set-cookie")).toMatch(/; Secure/i);
    const submit = (from: string) => fetch(`${origin}/api/tries`, {
      method: "POST", body: "{}",
      headers: { ...proxied, origin: from, cookie: headers.get("set-cookie")!.split(";")[0], "Content-Type": "application/json" },
    });
    expect((await submit(origin.replace("http:", "https:"))).status).toBe(400); // It got as far as reading the empty submission.
    expect((await submit(origin)).status).toBe(403);
  });

  async function newBrowser() {
    const firstPage = await fetch(origin);
    const setCookie = firstPage.headers.get("set-cookie");
    expect(setCookie).toMatch(/HttpOnly/i);
    const cookie = setCookie!.split(";")[0];
    const gameId = gameIdOn(await firstPage.text());
    const submit = (rule: string, submissionId = crypto.randomUUID()) => fetch(`${origin}/api/tries`, {
      method: "POST",
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ gameId, submissionId, rule }),
    });
    const refresh = async () => (await fetch(origin, { headers: { cookie } })).text();
    return { submit, refresh };
  }

  test.runIf(file === PRACTICE_PUZZLE)("production logs and request traces omit rules and quoted explanations", async () => {
    const { submit, refresh } = await newBrowser();
    expect((await submit("Carry a coral hummingbird umbrella.")).status).toBe(422);
    const scored = await submit(puzzle.examples[1].rule);
    expect(scored.status).toBe(200);
    const resumed = await refresh();
    const markers = ["Never give or sell", "Mia takes only one", "Ana takes two"];
    expect(markers.every((marker) => resumed.includes(marker))).toBe(true);
    await expect.poll(() => diagnostics.includes("/api/tries")).toBe(true);
    expect(["hummingbird", ...markers].some((marker) => diagnostics.includes(marker))).toBe(false);
  });

  test.runIf(file === PRACTICE_PUZZLE)("refresh restores the score and both reasons only for the guest who submitted", async () => {
    const { submit, refresh } = await newBrowser();
    const response = await submit(puzzle.examples[1].rule);
    expect(response.status).toBe(200);
    const resumed = await refresh();
    expect(resumed.includes("2 tries left")).toBe(true);
    expect(resumed.includes("7/10")).toBe(true);
    expect(resumed.includes("Give up")).toBe(true);
    expect(findSecrets(puzzle, resumed)).toEqual([
      "case u01", "case u03", "reason u01 for example b", "reason u03 for example b",
      "reason u03 for example c", // Both examples use the same sentence for Ana.
    ]);
    const fresh = await (await fetch(origin)).text();
    expect(fresh.includes("3 tries left")).toBe(true);
    expect(findSecrets(puzzle, fresh)).toEqual([]);
  });

  test.runIf(file === PRACTICE_PUZZLE)("refresh shows all ten cases for the best try and only offers the verified rule", async () => {
    const { submit, refresh } = await newBrowser();
    for (const index of [0, 2, 1]) expect((await submit(puzzle.examples[index].rule)).status).toBe(200);
    const page = await refresh();
    const html = page.split("<script>")[0];
    expect(html.includes("<textarea")).toBe(false);
    expect(html.includes("Give up")).toBe(false);
    expect(html.includes("Best score 9/10")).toBe(true);
    expect(html.includes("All ten cases for try 2")).toBe(true);
    expect(html.includes("Reveal a verified 10/10 rule")).toBe(true);
    expect(findSecrets(puzzle, html).filter((label) => label.startsWith("case "))).toHaveLength(10);
    expect(findSecrets(puzzle, page)).not.toContain("winning rule");
  });

  test("the winning rule matches all ten cases, and the page shows them", async () => {
    const { submit, refresh } = await newBrowser();
    expect((await submit(puzzle.winning.rule)).status).toBe(200);
    const html = (await refresh()).split("<script>")[0];
    expect(html.includes("Best score 10/10")).toBe(true);
    expect(findSecrets(puzzle, html).filter((label) => label.startsWith("case "))).toHaveLength(10);
  });

  test.runIf(file === PRACTICE_PUZZLE)("concurrent deliveries and a lost final reply recover the same tries", async () => {
    const { submit, refresh } = await newBrowser();
    const rule = puzzle.examples[1].rule;
    const first = crypto.randomUUID();
    const replies = await Promise.all([submit(rule, first), submit(rule, first)]);
    expect(replies.map(({ status }) => status)).toEqual([200, 200]);
    expect(await replies[0].json()).toEqual(await replies[1].json());
    expect((await refresh()).includes("2 tries left")).toBe(true);

    const second = crypto.randomUUID();
    await submit(rule, second);
    const recovered = await (await submit(rule, second)).json();
    expect(recovered).toMatchObject({ triesLeft: 1, history: [{ score: 7 }, { score: 7 }] });
    const last = crypto.randomUUID();
    const finished = await (await submit(rule, last)).json();
    expect(finished.finish.cases).toHaveLength(10);
    expect(await (await submit(rule, last)).json()).toEqual(finished);
    expect((await submit(rule)).status).toBe(409);
    expect((await refresh()).includes("Best score 7/10")).toBe(true);
  });

  test.runIf(file === PRACTICE_PUZZLE)("a new browser can recover both first submissions from concurrent tabs", async () => {
    const { submit, refresh } = await newBrowser();
    const replies = await Promise.all([submit(puzzle.examples[0].rule), submit(puzzle.examples[1].rule)]);
    expect(replies.map((response) => response.status)).toEqual([200, 200]);
    const refreshed = await refresh();
    expect(refreshed.includes("1 try left")).toBe(true);
    expect(refreshed.includes("5/10") && refreshed.includes("7/10")).toBe(true);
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
    return fetch(`${origin}/api/demo`, { method: "POST", body: JSON.stringify({ gameId: gameIdOn(page), exampleId }) });
  }

  function clientText() {
    const assets = readdirSync(".next/static", { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    if (assets.length === 0) throw new Error("No client assets to check");
    return [page, ...assets.map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))];
  }
});

function gameIdOn(html: string) {
  const gameId = html.match(/name="gameId"[^>]*value="([a-f0-9-]+)"/)?.[1];
  if (!gameId) throw new Error("The page has no game ID");
  return gameId;
}
