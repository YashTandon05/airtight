/** What a player pastes for friends. The link ends it, because some apps take in whatever follows a link. */
export function shareMessage(dateline: string, scores: number[], link: string) {
  const rows = scores.map((score) => `${"🟩".repeat(score)}${"⬜".repeat(10 - score)} ${score}`);
  return [dateline, `Best score ${Math.max(...scores)}/10`, "", ...rows, "", link].join("\n");
}
