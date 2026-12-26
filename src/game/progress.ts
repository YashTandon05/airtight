import type { ScoreFeedback, Verdict } from "./score.ts";

/** `reported` lists the situations whose verdict this player has reported. */
export type ScoredTry = { rule: string; reported?: string[] } & ScoreFeedback;
type CaseResult = { situation: string; target: Verdict; verdict: Verdict; reason: string };
export type Progress = {
  triesLeft: number;
  history: ScoredTry[];
  finish?: { bestIndex: number; cases: CaseResult[] };
};

export function bestScore(history: ScoredTry[]) {
  if (history.length === 0) return undefined;
  return Math.max(...history.map((entry) => entry.score));
}
