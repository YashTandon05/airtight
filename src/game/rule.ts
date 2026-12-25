export const MAX_WORDS = 15;
export const MAX_CHARACTERS = 120;

// Keep contractions together. Numbers form their own words, even without spaces.
const word = /\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*|\p{N}+/gu;
const markup = /<(?:\/?[a-z]|[!?])[^>]*>/i;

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
  else if (/[\p{Cc}\p{Cf}\p{Cs}]/u.test(rule.replace(/[\t\r\n]/g, "")) || markup.test(rule)) problem = "Use plain text only.";
  else if (banned.length) problem = "Replace the highlighted words.";
  return { words, characters, banned, problem };
}
