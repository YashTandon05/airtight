import { answerSchema } from "../src/game/score.ts";
import type { Puzzle } from "../src/game/puzzle.ts";

/** Private text, with a label that is safe to log in its place. */
export type LabeledText = { label: string; text: string };

/** The private parts of a puzzle: its winning rule, situations and reasons. */
export function puzzleSecrets({ cases, winning, examples }: Puzzle): LabeledText[] {
  const judged = [{ label: "the winning rule", ...winning }, ...examples.map((e) => ({ label: `example ${e.id}`, ...e }))];
  return [
    { label: "winning rule", text: winning.rule },
    ...cases.map(({ id, situation }) => ({ label: `case ${id}`, text: situation })),
    ...judged.flatMap(({ label, judgment }) =>
      answerSchema.parse(judgment).verdicts.map(({ caseId, reason }) => ({ label: `reason ${caseId} for ${label}`, text: reason })),
    ),
  ];
}

/** Names the private parts of a puzzle that appear in some text. Reports labels only, so output is safe to log. */
export function findSecrets(puzzle: Puzzle, text: string): string[] {
  return findLabeled(text, puzzleSecrets(puzzle));
}

/** Names the labeled texts that appear in some other text. */
export function findLabeled(text: string, secrets: LabeledText[]): string[] {
  const haystack = plain(text);
  return secrets.filter((secret) => haystack.includes(plain(secret.text))).map(({ label }) => label);
}

/** Letters and digits only, so HTML and JSON escaping can't hide a match. */
export function plain(text: string) {
  return text.replace(/&(?:#x?[0-9a-f]+|[a-z]+);|\\u[0-9a-f]{4}/gi, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}
