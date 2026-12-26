import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkPuzzle, type Puzzle } from "../src/game/puzzle.ts";
import { agreement, evaluate } from "../src/readings/evaluate.ts";
import { checkReadings, winningMismatches, type Readings, type RuleSet } from "../src/readings/readings.ts";
import { judgeInput } from "../src/server/judge.ts";
import { openAIJudge, prices, readingBound, settings } from "../src/server/openai.ts";
import { budgetLeft } from "../src/server/spending.ts";

type Development = { puzzle: Puzzle; ruleSet: RuleSet; readings: Readings; original: Readings };
const candidates = ["gpt-6-luna", "gpt-6.2-sol"] as const;
const runs = 3;

type Options = { directory: string; key: string; transport?: typeof fetch };

export async function compareJudges(data: Development, options: Options) {
  const plan = comparisonPlan(data);
  const judges = plan.models.map(({ model, price }) => ({
    model, price, judge: openAIJudge(model, options.key, options.transport, plan.holdout),
  }));
  if (await budgetLeft("testing") < plan.development + plan.holdout) {
    throw new Error("No open ledger or too little testing budget for the comparison and holdout");
  }
  const { puzzle, ruleSet, readings, original } = data;
  const ids = puzzle.cases.map(({ id }) => id);
  const changed = readings.verdicts.filter(({ ruleId, caseId, verdict }) =>
    original.verdicts.find((v) => v.ruleId === ruleId && v.caseId === caseId)?.verdict !== verdict);
  const revised = new Set(changed.map((v) => v.ruleId));
  const references = {
    readers: 1, decisions: readings.verdicts.length, unsure: readings.verdicts.filter((v) => v.unsure).length,
    revisedRules: revised.size, revisedDecisions: changed.length,
  };
  const source = options.transport ? "synthetic" : "development";
  const run = { started: new Date().toISOString(), source, plan, references };
  const file = (name: string) => join(options.directory, name);
  const save = (name: string, value: unknown) =>
    writeFileSync(file(name), JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  save("plan.json", run);
  writeFileSync(file("readings.jsonl"), "", { flag: "wx", mode: 0o600 });
  const models = [];
  for (const { model, price, judge } of judges) {
    const result = await evaluate(judge, puzzle, ruleSet.rules, runs, readings, {
      stopOnUnconfirmed: true,
      record: (reading) => appendFileSync(file("readings.jsonl"), JSON.stringify({ model, ...reading }) + "\n"),
    });
    const inputTokens = result.readings.reduce((n, r) => n + (r.usage?.inputTokens ?? 0), 0);
    const outputTokens = result.readings.reduce((n, r) => n + (r.usage?.outputTokens ?? 0), 0);
    models.push({
      model, ...result, inputTokens, outputTokens,
      tokenCost: result.unconfirmed ? null : inputTokens * price.input + outputTokens * price.output,
      original: agreement(ids, result.readings, original),
      unaffected: agreement(ids, result.readings.filter((r) => !revised.has(r.ruleId)), readings),
    });
    if (result.stopped || result.unconfirmed) break;
  }
  const complete = models.length === candidates.length && models.every((m) => !m.stopped && !m.unconfirmed);
  const charged = complete ? models.reduce((sum, m) => sum + m.charged, 0) : null;
  const tokenCost = complete ? models.reduce((sum, m) => sum + m.tokenCost!, 0) : null;
  const report = { ...run, models, complete, charged, tokenCost };
  save("report.json", report);
  return report;
}

/** All figures are millionths of a dollar. Planning never opens a ledger or calls OpenAI. */
export function comparisonPlan({ puzzle, ruleSet, readings, original }: Development) {
  if (checkPuzzle(puzzle).length) throw new Error("Invalid development puzzle");
  if (ruleSet.rules.length !== 10) throw new Error("Expected ten rules");
  if (readings.reader !== original.reader) throw new Error("Expected the same reader");
  for (const references of [readings, original]) {
    if (checkReadings(puzzle, ruleSet, references).length || references.pairs.length !== ruleSet.pairs.length ||
        winningMismatches(puzzle, ruleSet, references).length) {
      throw new Error("Check development references and the winning rule");
    }
  }
  const models = candidates.map((model) => {
    const bounds = ruleSet.rules.map(({ rule }) => readingBound(model, judgeInput(puzzle, rule)));
    return {
      model, price: prices[model], development: runs * bounds.reduce((sum, cost) => sum + cost, 0),
      holdout: 40 * readingBound(model),
    };
  });
  return {
    settings,
    instructionsVersion: createHash("sha256").update(judgeInput(puzzle, "").instructions).digest("hex"),
    scoringVersion: createHash("sha256").update(readFileSync("src/game/score.ts")).digest("hex"),
    runs, calls: runs * ruleSet.rules.length * models.length, models,
    development: models.reduce((sum, m) => sum + m.development, 0),
    holdout: Math.max(...models.map((m) => m.holdout)),
  };
}

export const dollars = (amount: number) => "$" + (amount / 1_000_000).toFixed(7).replace(/0$/, "");
const fraction = (count: { matches: number; total: number }) => `${count.matches}/${count.total}`;
function matches(result: ReturnType<typeof agreement>) {
  return `${fraction(result.cases)} verdicts, ${fraction(result.judgments)} whole judgments`;
}

/** Only aggregates go to stdout. The private report has the cases and reasons for review. */
export function comparisonSummary(report: Awaited<ReturnType<typeof compareJudges>>) {
  const { references, plan } = report;
  const lines = [
    report.source === "synthetic" ? "Synthetic comparison · simulated charges" : "Development comparison",
    `One reader, ${references.decisions} decisions, ${references.unsure} unsure, ${plan.runs} runs per rule`,
    `${references.revisedDecisions} revisions across ${references.revisedRules} rules after feedback`,
  ];
  for (const result of report.models) {
    const { model, human, original, unaffected, readings, repeatability, paraphrases } = result;
    const times = readings.map((r) => r.elapsedMs).sort((a, b) => a - b);
    const percentile = (p: number) => Math.round(times[Math.ceil(times.length * p) - 1]);
    if (!human || !paraphrases) throw new Error("Expected a comparison against human references");
    const different = human.differences.reduce((n, d) => n + d.caseIds.length, 0);
    const changes = paraphrases.changes.reduce((n, d) => n + d.caseIds.length, 0);
    lines.push(
      "", `${model} · ${readings.length} attempts, ${result.invalid} invalid or missing`,
      `  Revised references    ${matches(human)}, ${different} different verdicts`,
      `  Original references   ${matches(original)}`,
      `  Unaffected rules      ${matches(unaffected)}`,
      `  Repeatability         ${fraction(repeatability.cases)} cases, ${fraction(repeatability.rules)} rules`,
      `  Paraphrases           ${paraphrases.changes.length}/${paraphrases.compared} pairs differed, ` +
        `${changes}/${10 * paraphrases.compared} verdicts changed, ${paraphrases.scoreChanges} scores changed, ${paraphrases.skipped} skipped`,
      `  Ledger                ${dollars(result.charged)} settled, ${result.unconfirmed} unconfirmed`,
    );
    if (result.tokenCost !== null) lines.push(`  Token cost            ${dollars(result.tokenCost)}`);
    if (times.length) lines.push(`  Dispatch to settlement   p50 ${percentile(0.5)} ms, p95 ${percentile(0.95)} ms`);
    if (result.stopped) lines.push(`  Stopped (${result.stopped.reason})`);
  }
  lines.push("", report.charged === null ? "No final total. Review the incomplete run." :
    `Token cost ${dollars(report.tokenCost!)} · Ledger total ${dollars(report.charged)}`);
  return lines.join("\n");
}
