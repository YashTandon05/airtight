import type { BrowserContext, Locator, Page } from "playwright-core";

// What a player does on the page, for anything that plays the game in Chrome.

/** Opens a page and waits until React answers clicks and typing. */
export async function open(guest: BrowserContext, url: string) {
  const page = await guest.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  return page;
}

export const editor = (page: Page) => page.getByRole("textbox", { name: "Your rule" });
export const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
export const see = (page: Page, text: string, options?: { timeout: number }) =>
  page.getByText(text, { exact: true }).waitFor(options);
export const choice = (page: Page) => page.getByRole("combobox", { name: "What to share" });
export const link = (page: Page) => page.getByRole("textbox", { name: "Result link" });

export async function submit(page: Page, rule: string) {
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
