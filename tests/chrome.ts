import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";
import { afterAll, afterEach, beforeAll } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { open } from "../scripts/player.ts";
import { PRACTICE_PUZZLE } from "../src/server/load-puzzle.ts";
import "./database.ts";
import { startSite } from "./site.ts";

// For the files that play the production build in the copy of Chrome you already have. They cover
// what only a browser shows: what the page remembers and when it asks the server again.

export const [, seven, nine, , , eight] = practice.examples.map(({ rule }) => rule);
export const [mia, ben] = practice.cases.map(({ situation }) => situation); // The 7/10 rule lets Mia keep an umbrella for good.

export let chrome: Browser;
export let site: Awaited<ReturnType<typeof startSite>>;
beforeAll(async () => {
  chrome = await chromium.launch({ channel: "chrome", timeout: 60_000 }); // Its first start on a fresh CI machine took up to 13 seconds.
  site = await startSite({ puzzleFile: PRACTICE_PUZZLE });
}, 90_000);
afterEach(async () => {
  // Release every guest's tabs while the site is still running, including tabs with a simulated clock.
  await Promise.all(chrome.contexts().map((guest) => guest.close()));
});
afterAll(async () => {
  site?.stop();
  await chrome?.close();
});

/** Opens the page as a new guest, or in another tab of one who is already here. */
export const visit = async (guest?: BrowserContext, url = site.origin) => open(guest ?? await chrome.newContext(), url);

/** Opens the page on the smallest phone the game supports. */
export const visitOnSmallPhone = async () => visit(await chrome.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true }));

/** Whether all of something shows without scrolling the page or the question it's in. */
export const onScreen = (locator: Locator) => locator.evaluate((element) => new Promise<boolean>((resolve) => {
  new IntersectionObserver(([{ intersectionRatio }]) => resolve(intersectionRatio > 0.99)).observe(element);
}));

/** Every request that asks the server to do something, from now on. Measurements only tell it something. */
export function requests(page: Page) {
  const sent: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && !request.url().endsWith("/api/measurements")) sent.push(request.postDataJSON());
  });
  return sent;
}
