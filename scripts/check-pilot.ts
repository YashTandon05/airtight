// Plays the hosted pilot as two guests would. `npm run check:pilot` prints the plan, and adding `-- --paid` runs it.
// `.env.live` holds the site's address, its database and the OpenAI key.
import { chromium } from "playwright-core";
import { readingBound } from "../src/server/openai.ts";
import { budgetLeft } from "../src/server/spending.ts";
import { dollars } from "./format.ts";
import { PAID_CALLS, playPilot } from "./pilot.ts";

async function main(args: string[]) {
  if (args.length && (args.length !== 1 || args[0] !== "--paid")) {
    throw new Error("Use npm run check:pilot for a plan or add -- --paid to spend play funds.");
  }
  const { PILOT_URL, DATABASE_URL } = process.env;
  if (!PILOT_URL || !DATABASE_URL) throw new Error("Put PILOT_URL and DATABASE_URL in .env.live first.");
  const { origin } = new URL(PILOT_URL);
  const before = await budgetLeft("play");
  console.log(`Two guests will play today's game at ${origin}.`);
  console.log(`${PAID_CALLS} new rules cost at most ${dollars(PAID_CALLS * readingBound("gpt-6.1-terra"))} of the ${dollars(before)} left for play.`);
  if (!args.length) return "Plan only. No calls made.";

  const chrome = await chromium.launch({ channel: "chrome" });
  const { scores, networks, code } = await playPilot(chrome, origin, console.log).finally(() => chrome.close());
  console.log(`It cost ${dollars(before - await budgetLeft("play"))}. Look for ${code} in the host's logs. It's in every rule, so it shouldn't be there.`);
  const problems = [
    ...([...scores.alex, ...scores.bea].some((score) => score !== 5)
      ? [`The judge gave ${scores.alex.join(", ")} and ${scores.bea.join(", ")} to rules that should all score 5.`] : []),
    ...(networks > 1 ? ["The host trusts a network address that a visitor makes up, so the daily limit stops nobody."] : []),
  ];
  if (problems.length) throw new Error(problems.join("\n"));
  return "Everything worked.";
}

try {
  const result = await main(process.argv.slice(2));
  // An idle database connection would keep the program open for ten more seconds.
  process.stdout.write(`${result}\n`, () => process.exit());
} catch (error) {
  // The log in a browser error can quote the page.
  console.error((error as Error).message.split("\nCall log:")[0]);
  process.exit(1);
}
