/** The day real players first had the link. Its game is #1. */
const FIRST_DAY = Date.parse("2027-01-01");
const DAY_MS = 24 * 60 * 60 * 1000;

/** Names a Pacific day's game the same way on the page and in a shared message. */
export function dateline(day: string) {
  const date = new Date(day); // Midnight UTC, where every day has 24 hours.
  const number = (date.getTime() - FIRST_DAY) / DAY_MS + 1;
  return `Airtight #${number} · ${date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}`;
}
