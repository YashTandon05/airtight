import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { readingsSchema } from "../src/readings/readings.ts";
import { PRIVATE_FOLDER } from "../src/server/load-puzzle.ts";
import { compareJudges, comparisonPlan, comparisonSummary, dollars } from "./comparison.ts";
import { loadReadingInputs, readJson, READINGS_FOLDER } from "./readings-files.ts";

function loadDevelopment() {
  const read = (name: string) => readingsSchema.parse(readJson(join(READINGS_FOLDER, name)));
  return { ...loadReadingInputs(), readings: read("reader-1.json"), original: read("reader-1-original.json") };
}

async function main(args: string[]) {
  if (args.length && (args.length !== 1 || args[0] !== "--paid")) {
    throw new Error("Use npm run compare:judges for a plan or add -- --paid to spend testing funds.");
  }
  let data, plan;
  try {
    data = loadDevelopment();
    plan = comparisonPlan(data);
  } catch {
    throw new Error("Check the private development puzzle, both reference files and request limits. No calls made.");
  }
  for (const { model, development, holdout } of plan.models) {
    console.log(`${model} · up to ${dollars(development)} for development, ${dollars(holdout)} if selected for the holdout`);
  }
  console.log(`${plan.calls} calls plus 40 holdout calls need at most ${dollars(plan.development + plan.holdout)} of testing.`);
  if (!args.length) return console.log("Plan only. No calls made.");

  const env = join(PRIVATE_FOLDER, "..", ".env.local");
  if (existsSync(env)) process.loadEnvFile(env);
  const key = process.env.OPENAI_API_KEY;
  if (!key || !process.env.DATABASE_URL) {
    throw new Error("Set OPENAI_API_KEY and DATABASE_URL for the shared ledger. No calls made.");
  }
  const folder = join(PRIVATE_FOLDER, "comparisons");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const directory = mkdtempSync(join(folder, new Date().toISOString().replaceAll(":", "-") + "-"));
  console.log(`Private results in ${directory}`);
  try {
    const report = await compareJudges(data, { key, directory });
    console.log(comparisonSummary(report));
    if (!report.complete) process.exitCode = 1;
  } catch {
    // Provider, filesystem and database errors can include private inputs or credentials.
    throw new Error("Comparison stopped. Check the shared ledger, testing balance and private results before retrying.");
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
