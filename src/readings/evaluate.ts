import type { Puzzle } from "../game/puzzle.ts";
import { checkRule } from "../game/rule.ts";
import { scoreWithVerdicts, type Verdict } from "../game/score.ts";
import type { FreshJudge } from "../server/judge.ts";
import { isKnownUsage, type Usage } from "../server/spending.ts";
import type { Readings } from "./readings.ts";

type Pack = Pick<Puzzle, "setting" | "cases" | "bannedForms">;
type Rule = { id: string; rule: string };
type References = Pick<Readings, "verdicts" | "pairs">;
type Reading = {
  ruleId: string; run: number; elapsedMs: number;
  /** Millionths of a dollar, or null when the reservation still stands. */
  charged: number | null;
  callId?: string;
  httpStatus?: number;
  usage?: Usage;
  servedModel?: string;
} & (
  | { status: "scored"; score: number; verdicts: Record<string, Verdict>; reasons: Record<string, string> }
  | { status: "invalid" }
);

/** Reject an ambiguous comparison before dispatching even the first reading. */
function checkInputs(pack: Pack, rules: Rule[], runs: number, references?: References) {
  if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("Expected a positive, whole run count");
  const caseIds = pack.cases.map(({ id }) => id);
  if (caseIds.length !== 10 || new Set(caseIds).size !== 10) throw new Error("Expected ten distinct cases");
  const ruleIds = new Set(rules.map(({ id }) => id));
  if (ruleIds.size !== rules.length) throw new Error("Repeated rule ID");
  if (new Set(rules.map(({ rule }) => rule)).size !== rules.length) throw new Error("Repeated rule wording");
  const pairs = new Set<string>();
  for (const { ruleIds: [a, b] } of references?.pairs ?? []) {
    const key = JSON.stringify([a, b].sort());
    if (a === b || !ruleIds.has(a) || !ruleIds.has(b) || pairs.has(key)) {
      throw new Error("Expected a single decision per pair of distinct rules");
    }
    pairs.add(key);
  }
  for (const { id, rule } of rules) {
    const { problem } = checkRule(rule, pack.bannedForms);
    if (problem) throw new Error(`Rule ${id} breaks the puzzle limits. ${problem}`);
    if (references) {
      const given = references.verdicts.filter((v) => v.ruleId === id).map((v) => v.caseId);
      if (given.length !== caseIds.length || !caseIds.every((caseId) => given.includes(caseId))) {
        throw new Error(`Expected one reference verdict per case for rule ${id}`);
      }
    }
  }
  return caseIds;
}

/** Run the judge again for every reading. Only code on this side of the call sees targets. */
export async function evaluate(
  judge: FreshJudge, pack: Pack, rules: Rule[], runs: number, references?: References,
  options: { stopOnUnconfirmed?: boolean; record?: (reading: Reading) => void } = {},
) {
  const caseIds = checkInputs(pack, rules, runs, references);
  const readings: Reading[] = [];
  let stopped: { ruleId: string; run: number; reason: string } | undefined;
  checks: for (const { id, rule } of rules) {
    for (let run = 1; run <= runs; run++) {
      const start = performance.now();
      const result = await judge.fresh(pack, rule);
      if (result.status === "refused") {
        stopped = { ruleId: id, run, reason: result.reason };
        break checks;
      }
      const attempt = {
        ruleId: id, run, elapsedMs: performance.now() - start,
        charged: result.status === "settled" ? result.charged : null,
        callId: result.status === "unconfirmed" ? result.callId : undefined,
        httpStatus: result.reply?.httpStatus,
        usage: isKnownUsage(result.reply?.usage) ? result.reply.usage : undefined,
        servedModel: result.reply?.servedModel,
      };
      const score = scoreWithVerdicts(pack.cases, result.reply?.answer);
      if ("problem" in score) {
        readings.push({ ...attempt, status: "invalid" });
      } else {
        readings.push({
          ...attempt, status: "scored", score: score.feedback.score,
          verdicts: Object.fromEntries(score.verdicts.map(({ caseId, verdict }) => [caseId, verdict])),
          reasons: Object.fromEntries(score.verdicts.map(({ caseId, reason }) => [caseId, reason])),
        });
      }
      options.record?.(readings.at(-1)!);
      if (result.status === "settled" && result.exceededBound) {
        stopped = { ruleId: id, run, reason: "token bound exceeded" };
        break checks;
      }
      if (result.status === "unconfirmed" && options.stopOnUnconfirmed) {
        stopped = { ruleId: id, run, reason: "unconfirmed charge" };
        break checks;
      }
    }
  }
  return {
    readings, stopped,
    invalid: readings.filter((r) => r.status === "invalid").length,
    charged: readings.reduce((sum, r) => sum + (r.charged ?? 0), 0),
    unconfirmed: readings.filter((r) => r.charged === null).length,
    repeatability: repeatability(caseIds, readings),
    human: references && agreement(caseIds, readings, references),
    paraphrases: references && paraphrases(caseIds, readings, references.pairs),
  };
}

export function agreement(caseIds: string[], readings: Reading[], references: References) {
  const cases = { matches: 0, total: caseIds.length * readings.length };
  const judgments = { matches: 0, total: readings.length };
  const differences: { ruleId: string; run: number; caseIds: string[] }[] = [];
  for (const reading of readings) {
    if (reading.status !== "scored") continue;
    const { ruleId, run, verdicts } = reading;
    const reference = references.verdicts.filter((v) => v.ruleId === ruleId);
    const different = caseIds.filter((id) => verdicts[id] !== reference.find((v) => v.caseId === id)?.verdict);
    cases.matches += caseIds.length - different.length;
    if (different.length === 0) judgments.matches++;
    else differences.push({ ruleId, run, caseIds: different });
  }
  return { cases, judgments, differences };
}

/** A case counts once per rule and only if every fresh reading agrees. */
function repeatability(caseIds: string[], readings: Reading[]) {
  const cases = { matches: 0, total: 0 };
  const rules = { matches: 0, total: 0 };
  const changes: { ruleId: string; caseIds: string[] }[] = [];
  for (const [ruleId, group] of Map.groupBy(readings, (reading) => reading.ruleId)) {
    if (group.length < 2) continue;
    cases.total += caseIds.length;
    rules.total++;
    if (!group.every((r) => r.status === "scored")) continue;
    const changed = caseIds.filter((id) => group.some((r) => r.verdicts[id] !== group[0].verdicts[id]));
    cases.matches += caseIds.length - changed.length;
    if (changed.length === 0) rules.matches++;
    else changes.push({ ruleId, caseIds: changed });
  }
  return { cases, rules, changes };
}

/** Compare like-numbered runs. A missing partner cannot count as agreement. */
function paraphrases(caseIds: string[], readings: Reading[], pairs: References["pairs"]) {
  let compared = 0, skipped = 0, scoreChanges = 0;
  const changes = [];
  for (const [run, group] of Map.groupBy(readings, (reading) => reading.run)) {
    for (const { ruleIds, sameMeaning } of pairs) {
      if (!sameMeaning) continue;
      const [a, b] = ruleIds.map((id) => group.find((r) => r.ruleId === id));
      if (a?.status !== "scored" || b?.status !== "scored") {
        skipped++;
        continue;
      }
      compared++;
      if (a.score !== b.score) scoreChanges++;
      const changed = caseIds.filter((id) => a.verdicts[id] !== b.verdicts[id]);
      if (changed.length) changes.push({ ruleIds, run, caseIds: changed, scores: [a.score, b.score] });
    }
  }
  return { compared, skipped, scoreChanges, changes };
}
