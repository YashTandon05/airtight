import type { ScoreFeedback, Verdict } from "./score.ts";

/** `reported` lists the situations whose verdict this player has reported. */
export type ScoredTry = { rule: string; reported?: string[] } & ScoreFeedback;
type CaseResult = { situation: string; target: Verdict; verdict: Verdict; reason: string };
export type Progress = {
  triesLeft: number;
  history: ScoredTry[];
  finish?: { bestIndex: number; cases: CaseResult[] };
};

/** Whether the page has shown this player how one of their tries was read in a situation. */
export function hasSeen({ history, finish }: Progress, number: number, situation: string) {
  const entry = history[number - 1];
  const shown = finish?.bestIndex === number - 1 ? finish.cases : [entry?.allowedInError, entry?.bannedInError];
  return shown.some((verdict) => verdict?.situation === situation);
}

export function bestScore(history: ScoredTry[]) {
  if (history.length === 0) return undefined;
  return Math.max(...history.map((entry) => entry.score));
}
