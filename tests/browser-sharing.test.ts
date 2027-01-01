import { devices, type Route } from "playwright-core";
import { expect, test } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { choice, disagree, editor, link, messageToShare, open, press, report, reported, see, submit } from "../scripts/player.ts";
import { measurements } from "../src/server/measurements.ts";
import { ben, chrome, eight, mia, nine, onScreen, requests, seven, site, visit, visitOnSmallPhone } from "./chrome.ts";

async function finishWithTie() {
  const page = await visit();
  await submit(page, nine);
  await see(page, "2 tries left");
  await submit(page, seven);
  await see(page, "1 try left");
  await submit(page, nine);
  await see(page, "Best score 9/10");
  return page;
}

test("sharing starts with scores alone and offers only the two best tries", async () => {
  const alex = await finishWithTie();
  expect(await choice(alex).getByRole("option").allTextContents()).toEqual([
    "Scores only", "Include rule from try 1", "Include rule from try 3",
  ]);
  expect(await choice(alex).inputValue()).toBe("scores");
  await press(alex, "Create link");
  const scores = new URL(await link(alex));
  expect(scores.origin).toBe(site.origin);
  expect(scores.pathname + scores.search + scores.hash).toMatch(/^\/#result=[a-f0-9-]{36}$/);
  for (const number of [1, 3]) {
    await choice(alex).selectOption({ label: `Include rule from try ${number}` });
    expect(await messageToShare(alex).count()).toBe(0);
    await press(alex, "Create link");
    expect(await link(alex)).not.toBe(scores.href);
  }
});

test("feedback on a yellow tied best stays in dark ink when the player switches to dark mode", async () => {
  const page = await finishWithTie();
  const tied = page.getByRole("list", { name: "Your tries" }).getByRole("listitem").filter({ hasText: "Try 3 · Best" });
  await tied.getByText("What went wrong").click();
  await disagree(tied).waitFor();
  const ink = () => tied.locator("summary, article h3, article p, button").evaluateAll(
    (parts) => parts.map((part) => getComputedStyle(part).color),
  );
  await page.emulateMedia({ colorScheme: "light" });
  const light = await ink();
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await ink()).toEqual(light);
});

test("a link counts as copied once someone copies it, with the button or by hand", async () => {
  const alex = await finishWithTie();
  await alex.context().grantPermissions(["clipboard-write"], { origin: site.origin });
  const recorded: unknown[] = [];
  alex.on("response", (response) => {
    if (!response.url().endsWith("/api/measurements") || response.status() !== 204) return;
    const measurement = response.request().postDataJSON();
    if ("copied" in measurement) recorded.push(measurement);
  });
  // The page says which kind of link it was. The link itself stays out of the measurement.
  const [scores, withRule] = ["scores", 1].map((copied) => ({ gameId: expect.any(String), copied }));
  await press(alex, "Create link");
  await press(alex, "Copy message");
  await see(alex, "Message copied.");
  await expect.poll(() => recorded).toEqual([scores]);

  await alex.evaluate(() => void (navigator.clipboard.writeText = () => Promise.reject(new Error("Blocked"))));
  await choice(alex).selectOption({ label: "Include rule from try 1" });
  await press(alex, "Create link");
  await press(alex, "Copy message");
  await see(alex, "Select and copy the message below.");
  await alex.waitForLoadState("networkidle");
  expect(recorded).toEqual([scores]); // Nothing is on the clipboard yet.
  await alex.keyboard.press("ControlOrMeta+C");
  await expect.poll(() => recorded).toEqual([scores, withRule]);
});

test("a copied message names the day as the page does, and a small phone shows that it was copied", async () => {
  const page = await visitOnSmallPhone();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: site.origin });
  await submit(page, practice.winning.rule);
  await press(page, "Create link");
  await press(page, "Copy message");
  await see(page, "Message copied.");
  expect(await onScreen(page.getByText("Message copied."))).toBe(true);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.split(/\r?\n/)).toEqual([ // Windows adds the \r.
    await page.locator(".dateline").innerText(), "Best score 10/10", "", "🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩 10", "", await link(page),
  ]);
});

test("play and sharing carry on when nothing can be measured", async () => {
  const guest = await chrome.newContext({ permissions: ["clipboard-write"] });
  await guest.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", { get() { throw new DOMException("Blocked", "SecurityError"); } });
  });
  const page = await visit(guest);
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => void errors.push(message)); // Includes promises that nobody caught.
  await page.route("**/api/measurements", (route) => route.abort());
  await submit(page, practice.winning.rule);
  await see(page, "Best score 10/10");
  await press(page, "Create link");
  const lost = page.waitForEvent("requestfailed", { timeout: 10_000 });
  await press(page, "Copy message");
  await see(page, "Message copied.");
  expect((await lost).url()).toContain("/api/measurements");
  expect(errors).toEqual([]);
});

test("a second browser sees all scores and both best tries, but only an included rule after finishing", async () => {
  const alex = await finishWithTie();
  await press(alex, "Create link");
  const scores = await link(alex);
  await choice(alex).selectOption({ label: "Include rule from try 3" });
  await press(alex, "Create link");
  const included = await link(alex);

  const bea = await visit(undefined, scores);
  const friend = bea.getByRole("region", { name: "Friend’s result" });
  async function compare(message: string) {
    await friend.getByText(message, { exact: true }).waitFor();
    const tries = await friend.getByRole("listitem").allInnerTexts();
    expect(tries.map((text) => text.replace(/\s+/g, " "))).toEqual([
      "Try 1 9/10 Best", "Try 2 7/10", "Try 3 9/10 Best",
    ]);
    expect((await friend.innerText()).includes(nine)).toBe(message === nine);
  }
  await compare("Your friend shared scores only.");
  await bea.goto(included);
  await compare("Finish today’s puzzle to see your friend’s rule.");
  await submit(bea, eight);
  await see(bea, "2 tries left");
  await compare("Finish today’s puzzle to see your friend’s rule.");
  await press(bea, "Give up");
  await press(bea, "Finish now");
  await compare(nine);
  expect(await onScreen(friend.getByText(nine, { exact: true }))).toBe(true);
  await bea.goto(scores);
  await compare("Your friend shared scores only.");
});

test("a link still opens with a full stop after it, and one that got cut off says so", async () => {
  const alex = await finishWithTie();
  await press(alex, "Create link");
  const url = await link(alex);
  const bea = await visit(undefined, `${url}.`);
  await see(bea, "Your friend shared scores only.");
  await bea.goto(url.slice(0, -1));
  await see(bea, "This link is incomplete. Ask your friend to send it again.");
});

test("a choice that the Back button restores is the one the link includes", async () => {
  const alex = await finishWithTie();
  await choice(alex).selectOption({ label: "Include rule from try 3" });
  await alex.goto(`${site.origin}/icon.svg`);
  await alex.goBack({ waitUntil: "networkidle" });
  expect(await choice(alex).inputValue()).toBe("3");
  await press(alex, "Create link");
  const bea = await visit(undefined, await link(alex));
  await see(bea, "Finish today’s puzzle to see your friend’s rule.");
});

test("a friend's result stays on the page while it's checked again, and when that fails", async () => {
  const alex = await finishWithTie();
  await press(alex, "Create link");
  const bea = await visit(undefined, await link(alex));
  const shown = bea.getByRole("region", { name: "Friend’s result" });
  await shown.waitFor();
  const checked = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await bea.route("**/api/tries", async (route) => {
    checked.resolve();
    await release.promise;
    await route.abort();
  });
  await bea.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // As when someone comes back from another app.
  await checked.promise;
  expect(await shown.isVisible()).toBe(true);
  const failed = bea.waitForEvent("requestfailed");
  release.resolve();
  await failed;
  await bea.waitForTimeout(100); // Long enough to show a failure.
  expect(await shown.isVisible()).toBe(true);
});

test("a keyboard player continues from the report they sent and the link they made", async () => {
  const page = await finishWithTie();
  const focused = () => page.evaluate(() => document.activeElement?.textContent);
  await page.getByRole("button", { name: "Create link" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(focused).toBe("Copy message");
  const match = page.locator(".cases li", { hasText: ben });
  await disagree(match).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await reported(match);
  await expect.poll(focused).toBe("Reported");
});

test("a shared rule stays out of previews and the whole result disappears at reset", async () => {
  // This rule is absent from the public examples. Its appearance would give the puzzle away.
  const alex = await visit();
  await submit(alex, practice.winning.rule);
  await choice(alex).selectOption({ label: "Include rule from try 1" });
  await press(alex, "Create link");
  const url = await link(alex);
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#result=[a-f0-9-]{36}$/);
  const preview = await fetch(url, { headers: { "user-agent": "Twitterbot/1.0" } });
  expect(preview.status).toBe(200);
  expect((await preview.text()).includes(practice.winning.rule)).toBe(false);

  const bea = await visit(undefined, url);
  await see(bea, "Finish today’s puzzle to see your friend’s rule.");
  expect((await bea.content()).includes(practice.winning.rule)).toBe(false);
  await submit(bea, eight);
  await press(bea, "Give up");
  await press(bea, "Finish now");
  await see(bea, practice.winning.rule);

  // Even a clock a day ahead can't close a live link early.
  await bea.clock.install({ time: new Date(Date.now() + 26 * 60 * 60 * 1000) });
  const reopened = await bea.reload({ waitUntil: "networkidle" });
  expect((await reopened!.text()).includes(practice.winning.rule)).toBe(false);
  expect((await bea.content()).includes(practice.winning.rule)).toBe(true);

  // A slow clock can't extend the life of a result that's already open.
  await bea.clock.setSystemTime(new Date(Date.now() - 26 * 60 * 60 * 1000));
  await bea.reload({ waitUntil: "networkidle" });
  await see(bea, practice.winning.rule);
  await bea.clock.fastForward(26 * 60 * 60 * 1000); // Even the longest Pacific day has ended.
  await see(bea, "Today’s links have expired. Refresh for the new game.");
  expect(await bea.getByRole("region", { name: "Friend’s result" }).count()).toBe(0);
  expect((await bea.content()).includes(practice.winning.rule)).toBe(false);
});

test("restoring a suspended result checks the friend's finish again", async () => {
  const alex = await finishWithTie();
  await choice(alex).selectOption({ label: "Include rule from try 1" });
  await press(alex, "Create link");
  const bea = await visit(undefined, await link(alex));
  await see(bea, "Finish today’s puzzle to see your friend’s rule.");
  const other = await visit(bea.context());
  await submit(other, practice.winning.rule);
  await see(other, "Best score 10/10");

  // Chrome can restore a page from memory without reloading it.
  await bea.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await bea.getByRole("region", { name: "Friend’s result" }).getByText(nine, { exact: true }).waitFor();
});

test("only Send report sends a verdict, and the score, tries and draft stay as they were", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  await editor(page).fill("Take one umbrella.");
  const sent = requests(page);
  const miss = page.locator(".history article", { hasText: mia });
  for (const cancel of [() => press(page, "Cancel"), () => page.keyboard.press("Escape")]) {
    await disagree(miss).click();
    await see(page, "Was your rule misread?");
    await cancel();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  expect(sent).toEqual([]);

  await report(page, miss);
  expect(sent).toEqual([{ gameId: expect.any(String), disagree: 1, situation: mia }]);
  await see(page, "2 tries left");
  await see(page, "7/10");
  expect(await editor(page).inputValue()).toBe("Take one umbrella.");
  await page.reload({ waitUntil: "networkidle" });
  await reported(miss);
  expect(await disagree(page.locator(".history")).count()).toBe(1); // The other miss is still theirs to question.
});

test("a finished page can report a match on the best try and a miss on the last one", async () => {
  const page = await visit();
  await submit(page, eight);
  await see(page, "2 tries left");
  await submit(page, nine);
  await see(page, "1 try left");
  await submit(page, seven);
  await see(page, "Best score 9/10");
  const sent = requests(page);
  const cases = page.locator(".cases li");
  expect(await disagree(cases).count()).toBe(10);
  await report(page, cases.filter({ hasText: ben }));

  const last = page.getByRole("list", { name: "Your tries" }).getByRole("listitem").nth(2);
  await last.getByText("What went wrong").click();
  await report(page, last.locator("article", { hasText: mia }));
  expect(sent).toMatchObject([{ disagree: 2, situation: ben }, { disagree: 3, situation: mia }]);
  await see(page, "Best score 9/10");
});

test("the report form stays open and usable when a score arrives behind it", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  let release = () => {};
  const held = new Promise<void>((resolve) => void (release = resolve));
  await page.route("**/api/tries", async (route) => {
    await held;
    await route.continue();
  }, { times: 1 });
  await submit(page, eight);
  await disagree(page.locator(".history article", { hasText: mia })).click();
  release();
  await see(page, "1 try left");
  expect(await page.getByRole("dialog").isVisible()).toBe(true);
  await press(page, "Cancel");
  await editor(page).fill("Take one umbrella."); // A form that's hidden but still open would block the page.
});

test("the last score leaves an open report for the player to send", async () => {
  const page = await visit();
  await submit(page, eight);
  await see(page, "2 tries left");
  await submit(page, seven);
  await see(page, "1 try left");
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/tries", async (route) => {
    await promise;
    await route.continue();
  }, { times: 1 });
  await submit(page, nine);
  await disagree(page.locator(".history details[open] article", { hasText: mia })).click();
  const sent = requests(page);
  resolve();
  await see(page, "Best score 9/10");
  expect(await page.getByRole("dialog").isVisible()).toBe(true);
  expect(sent).toEqual([]);
  await press(page, "Send report");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  expect(sent).toEqual([{ gameId: expect.any(String), disagree: 2, situation: mia }]);
  const second = page.getByRole("list", { name: "Your tries" }).getByRole("listitem").nth(1);
  await second.getByText("What went wrong").click();
  await reported(second.locator("article", { hasText: mia }));
});

test("a report whose reply got lost says so in view and can be sent again", async () => {
  const page = await visitOnSmallPhone();
  await submit(page, seven);
  await see(page, "2 tries left");
  let replies = 0;
  await page.route("**/api/tries", async (route) => {
    if (replies++) return route.continue();
    await route.fetch(); // The server keeps the report, but the reply never arrives.
    return route.abort();
  });
  const miss = page.locator(".history article", { hasText: mia });
  await disagree(miss).click();
  await press(page, "Send report");
  const message = page.getByRole("dialog").getByText("Couldn’t confirm your report. Send it again.");
  await message.waitFor();
  expect(await onScreen(message)).toBe(true);
  expect(await page.getByRole("dialog").getByRole("button").allTextContents()).toEqual(["Close", "Send report"]); // Too late to cancel.
  await press(page, "Send report");
  await reported(miss);
  expect(replies).toBe(2);
});

test("a report that fails after its form is closed says so beside the verdict", async () => {
  const page = await visit();
  await submit(page, seven);
  await see(page, "2 tries left");
  const closed = Promise.withResolvers<void>();
  await page.route("**/api/tries", async (route) => {
    await closed.promise;
    await route.abort();
  }, { times: 1 });
  const miss = page.locator(".history article", { hasText: mia });
  await disagree(miss).click();
  await press(page, "Send report");
  await press(page, "Close");
  closed.resolve();
  await miss.getByText("Couldn’t confirm your report. Send it again.").waitFor();
  await report(page, miss);
});

test("demo feedback stays with the selected example and leaves the draft and tries alone", async () => {
  const page = await visit(await chrome.newContext({ viewport: { width: 360, height: 800 } }));
  await editor(page).fill("Take an umbrella.");
  const demo = page.getByRole("region", { name: "Demo" });
  expect(await demo.getByRole("button", { name: seven }).isVisible()).toBe(false);
  await demo.getByText("Demo", { exact: true }).click();
  await press(page, seven);
  await demo.getByText(mia).waitFor();
  const selected = demo.getByRole("listitem").filter({ has: page.getByRole("button", { expanded: true }) });
  expect(await selected.getByText("Demo score 7/10").isVisible()).toBe(true);
  expect(await disagree(demo).count()).toBe(0);
  await see(page, "3 tries left");
  expect(await editor(page).inputValue()).toBe("Take an umbrella.");
});

test("tapping an open demo rule closes it, even before its score arrives", async () => {
  const phone = await chrome.newContext(devices["Pixel 7"]);
  const page = await phone.newPage(); // Touch only. Once a mouse has clicked, Chrome forgets what was tapped last.
  await page.goto(site.origin, { waitUntil: "networkidle" });
  const demo = page.getByRole("region", { name: "Demo" });
  const opened = demo.getByRole("button", { expanded: true });
  const tap = (rule: string) => demo.getByRole("button", { name: rule }).tap();
  const shade = (rule: string) => demo.getByRole("button", { name: rule }).evaluate((button) => getComputedStyle(button).backgroundColor);
  await demo.getByText("Demo", { exact: true }).tap();
  await expect.poll(() => onScreen(demo.getByRole("button", { name: seven }))).toBe(true); // It starts at the bottom edge.
  const sent = requests(page);
  await tap(seven);
  await demo.getByText(mia).waitFor();
  await tap(seven);
  expect(await opened.count()).toBe(0);
  expect(await demo.getByText(mia).count()).toBe(0);
  expect(sent).toHaveLength(1);
  await expect.poll(() => shade(seven)).toBe(await shade(nine));

  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/demo", async (route) => {
    await promise;
    await route.continue();
  });
  await tap(seven);
  await see(page, "Getting the score…");
  await tap(seven);
  const arrived = page.waitForResponse("**/api/demo");
  resolve();
  await (await arrived).finished();
  await tap(nine);
  await see(page, "Demo score 9/10");
  expect(await opened.count()).toBe(1);
  expect(await demo.getByText(mia).count()).toBe(0);
});

test("picking a demo rule again after its score didn't load tries once more", async () => {
  const page = await visit();
  await page.getByText("Demo", { exact: true }).click();
  const hostError = { status: 500, json: { error: { code: "500", message: "A server error has occurred" } } };
  for (const fail of [(route: Route) => route.abort(), (route: Route) => route.fulfill(hostError)]) {
    await page.route("**/api/demo", fail, { times: 1 });
    await press(page, seven);
    await see(page, "That score didn’t load. Pick the rule again to retry.");
  }
  await press(page, seven);
  await see(page, "Demo score 7/10");
});
