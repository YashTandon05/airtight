// Has the live judge read the winning rules of private puzzles. Keep a puzzle out of rotation if its own rule can't win.
// `npm run check:puzzles` prints the plan, and adding `-- --paid` runs it. Name puzzles to check only those, and add
// `--rule "..."` to read another rule for one of them. It prints no private text, and saves the readings in private/checks.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { judgeInput } from "../src/server/judge.ts";
import { loadPuzzle, PRIVATE_FOLDER, PRIVATE_PUZZLES } from "../src/server/load-puzzle.ts";
import { checkOpenAIAccess, readingBound } from "../src/server/openai.ts";
import { fail, finish } from "./command.ts";
import { dollars, plural } from "./format.ts";
import { MODEL } from "./pilot.ts";
import { checkPuzzles } from "./puzzle-check.ts";

async function main() {
  const { values: { paid, rule }, positionals } = parseArgs({
    allowPositionals: true, options: { paid: { type: "boolean" }, rule: { type: "string" } },
  });
  const saved = existsSync(PRIVATE_PUZZLES) ? readdirSync(PRIVATE_PUZZLES).map((file) => basename(file, ".json")) : [];
  const names = positionals.length ? positionals : saved;
  if (!names.length) throw new Error("This checkout has no private puzzles.");
  if (rule !== undefined && names.length !== 1) throw new Error("Name the one puzzle that --rule is for.");
  const checks = names.map((name) => {
    const puzzle = loadPuzzle(join(PRIVATE_PUZZLES, `${name}.json`));
    return { puzzle, rule: rule ?? puzzle.winning.rule };
  });
  const most = checks.reduce((sum, check) => sum + readingBound(MODEL, judgeInput(check.puzzle, check.rule)), 0);
  console.log(`${plural(checks.length, "reading")} by ${MODEL} for ${names.join(", ")}, at most ${dollars(most)} of testing money.`);
  if (!paid) return "Plan only. No calls made.";

  const env = join(PRIVATE_FOLDER, "..", ".env.live");
  if (existsSync(env)) process.loadEnvFile(env);
  const key = process.env.OPENAI_API_KEY;
  checkOpenAIAccess(key);
  const results = await checkPuzzles(checks, { key });
  const folder = join(PRIVATE_FOLDER, "checks");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${new Date().toISOString().replaceAll(":", "-")}-${names.join("-")}.json`), JSON.stringify(results, null, 2));
  for (const { line } of results) console.log(line);
  console.log(`It cost ${dollars(results.reduce((sum, { charged }) => sum + charged, 0))}.`);
  if (results.some(({ score }) => score === undefined)) throw new Error("Not every rule was read. Run it again for those puzzles.");
  if (rule === undefined && results.some(({ score }) => score !== 10)) throw new Error("A winning rule didn't win, so keep that puzzle out of rotation.");
  return "Done.";
}

try {
  finish(await main());
} catch (error) {
  fail(error);
}
