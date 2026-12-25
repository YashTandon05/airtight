import { answerSchema } from "../src/game/score.ts";
import type { Puzzle } from "../src/game/puzzle.ts";

/**
 * Names the private parts of a puzzle that appear in some text: its winning
 * rule, situations and reasons. Reports labels only, so output is safe to log.
 */
export function findSecrets({ cases, winning, examples }: Puzzle, text: string): string[] {
  const judged = [{ label: "the winning rule", ...winning }, ...examples.map((e) => ({ label: `example ${e.id}`, ...e }))];
  return findLabeled(text, [
    { label: "winning rule", text: winning.rule },
    ...cases.map(({ id, situation }) => ({ label: `case ${id}`, text: situation })),
    ...judged.flatMap(({ label, judgment }) =>
      answerSchema.parse(judgment).verdicts.map(({ caseId, reason }) => ({ label: `reason ${caseId} for ${label}`, text: reason })),
    ),
  ]);
}

/** Names the labeled texts that appear in some other text. */
export function findLabeled(text: string, secrets: { label: string; text: string }[]): string[] {
  const haystack = plain(text);
  return secrets.filter((secret) => haystack.includes(plain(secret.text))).map(({ label }) => label);
}

/** Letters and digits only, so HTML and JSON escaping can't hide a match. */
function plain(text: string) {
  return text.replace(/&#x27;|&quot;|&amp;|\\u[0-9a-f]{4}/gi, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}
