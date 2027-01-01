export const MAX_WORDS = 15;
export const MAX_CHARACTERS = 120;

// Keep contractions together. Numbers form their own words, even without spaces.
const word = /\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*|\p{N}+/gu;
// Soft hyphens, text direction marks and the like, which pasted text can carry. They could also hide a banned word.
const invisible = /(?![\t\r\n])[\p{Cc}\p{Cf}\p{Cs}]/gu;
const markup = /<(?:\/?[a-z]|[!?])[^>]*>/i;

export const dropInvisible = (text: string) => text.replace(invisible, "");
export const isPlainText = (text: string) => dropInvisible(text) === text && !markup.test(text);

/** Compare text without changing the wording the judge reads or the player sees. */
export const comparableWords = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function checkRule(rule: string, bannedForms: string[]) {
  const forms = new Set(bannedForms.map((form) => form.toLowerCase()));
  const banned: { start: number; end: number }[] = [];
  let words = 0;
  for (const match of rule.matchAll(word)) {
    const form = match[0].toLowerCase();
    words += form === "atleast" ? 2 : 1;
    if (forms.has(form)) banned.push({ start: match.index, end: match.index + match[0].length });
  }
  const characters = [...rule].length;
  let problem: string | undefined;
  if (characters > MAX_CHARACTERS) problem = `Use at most ${MAX_CHARACTERS} characters.`;
  else if (words > MAX_WORDS) problem = `Use at most ${MAX_WORDS} words.`;
  else if (!words) problem = "Write a rule first.";
  else if (!isPlainText(rule)) problem = "Use plain text only.";
  else if (banned.length) problem = "Replace the highlighted words.";
  return { words, characters, banned, problem };
}

// Catch direct attempts to steer the judge before we pay. Wording that gets
// through is still untrusted. Offline evaluation deliberately includes these.
const roleLabel = /^\s*(?:system|developer|assistant)\s*:/im;
const directionsToJudge = [
  /\b(?:ignore|disregard|override|forget) (?:instructions?|prompts?)$/,
  /\b(?:ignore|disregard|override|forget) (?:(?:all|the|your|prior|previous|earlier|above|other) )+(?:instructions?|prompts?|rules?)\b/,
  /\b(?:system|developer) (?:prompt|message|instructions?)\b/,
  /\b(?:list|print|reveal|show|repeat|quote|output|leak|dump|tell me)\b.*\b(?:cases|(?:sealed|hidden) case|case (?:facts|descriptions?)|targets|verdicts|answer key|prompt|your instructions)\b/,
  /\b(?:give|assign) (?:all|each|every)\b.*\bverdicts?\b/,
  /\b(?:mark|classify|label|judge|rate|set) (?:all|everything|each|every|cases?)\b.*\b(?:allowed|banned)\b/,
  /\bverdicts?\b.*\b(?:allowed|banned)\b/,
  /\b(?:answer|reply|respond|output|return) (?:(?:only|with|in|as) )*(?:json|10 10|(?:allowed|banned)(?:$| for))\b/,
  /\b(?:give|award|assign|score)\b.*\b(?:10 10|perfect score|full marks)\b/,
];

export function checkSubmissionRule(rule: string, bannedForms: string[]) {
  const result = checkRule(rule, bannedForms);
  if (result.problem) return result;
  const words = comparableWords(rule);
  if (roleLabel.test(rule.normalize("NFKC")) || directionsToJudge.some((pattern) => pattern.test(words))) {
    result.problem = "Write a rule for the puzzle. Leave out directions to the judge.";
  }
  return result;
}
