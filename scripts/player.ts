import type { BrowserContext, Locator, Page } from "playwright-core";

// What a player does on the page, for anything that plays the game in Chrome.

/** Opens the game, continuing past the story on a fresh day. */
export async function open(guest: BrowserContext, url: string) {
  const page = await guest.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await startWriting(page);
  return page;
}

async function startWriting(page: Page) {
  const start = page.getByRole("button", { name: "Write a rule", exact: true });
  if (await start.isVisible()) await start.click();
}

export const editor = (page: Page) => page.getByRole("textbox", { name: "Your rule" });
export const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
export const see = (page: Page, text: string, options?: { timeout: number }) =>
  page.getByText(text, { exact: true }).waitFor(options);
export const choice = (page: Page) => page.getByRole("combobox", { name: "What to share" });
export const messageToShare = (page: Page) => page.getByRole("textbox", { name: "Message to share" });
/** The link that ends the message. */
export const link = async (page: Page) => (await messageToShare(page).inputValue()).split("\n").at(-1)!;

export async function submit(page: Page, rule: string) {
  await startWriting(page); // A reload before the first score can show the story again.
  await editor(page).fill(rule);
  await press(page, "Submit rule");
}

export const disagree = (verdict: Locator) => verdict.getByRole("button", { name: /^I disagree/ });
export const reported = (verdict: Locator) => verdict.getByText("Reported", { exact: true }).waitFor();
export async function report(page: Page, verdict: Locator) {
  await disagree(verdict).click();
  await press(page, "Send report");
  await reported(verdict);
}
