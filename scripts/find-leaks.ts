import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { checkPuzzle, puzzleSchema } from "../src/game/puzzle.ts";
import { verdictSchema } from "../src/game/score.ts";
import { findLabeled, plain, puzzleSecrets, type LabeledText } from "./puzzle-secrets.ts";

type Places = {
  repository: string;
  privateFolder: string;
  /** The seal of each finished private puzzle, by file name. */
  seals: Record<string, string>;
  /** Git objects about to be pushed. They may not be on any branch. */
  pushed?: string[];
};

type Private = { texts: LabeledText[]; caseIds: string[]; problems: string[] };

/**
 * Lists private text in public files or Git history, and anything that keeps
 * the search from being complete. Names where text is without printing it.
 */
export function findLeaks({ repository, privateFolder, seals, pushed = [] }: Places): string[] {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repository, encoding: "utf8", maxBuffer: 2 ** 30 });
  const gitPaths = (...args: string[]) => [...new Set(git(...args).split("\0").map((path) => path.trim()).filter(Boolean))];
  // -m shows what each merge added, and --text shows binary files.
  const log = ["log", "--all", ...pushed, "-m", "--no-color", "--no-ext-diff", "--no-textconv"];

  const { texts, caseIds, problems } = readPrivate(privateFolder, seals);
  const search = (place: string, text: string) => {
    const found = [...findLabeled(text, texts), ...(listsVerdicts(text, caseIds) ? ["verdicts by case ID"] : [])];
    problems.push(...found.map((label) => `${place} contains ${label}`));
  };

  problems.push(...gitPaths("ls-files", "-z", "--", "private").map((path) => `Git tracks ${path}`));
  problems.push(...gitPaths(...log, "--name-only", "--format=", "-z", "--", "private").map((path) => `Git history contains ${path}`));

  for (const path of gitPaths("ls-files", "-z", "--cached", "--others", "--exclude-standard")) {
    // Git lists a worktree inside the repository as a folder. Its commits are in the history below.
    const file = join(repository, path);
    if (statSync(file, { throwIfNoEntry: false })?.isFile()) search(path, readFileSync(file, "utf8"));
  }
  const tagMessages = git("for-each-ref", "--format=%(contents)");
  const pushedObjects = pushed.map((id) => git("cat-file", "-p", id));
  search("Git history", [git(...log, "--patch", "--text", "--format=%B"), tagMessages, ...pushedObjects].join("\n"));

  return [...new Set(problems)];
}

/** A puzzle file with its salt, which stops anyone from guessing cases and trying them against the public seal. */
const sealedPuzzle = puzzleSchema.extend({ salt: puzzleSchema.shape.id.default("") });

/** Hashes the salt and cases in a puzzle file. The committed hash shows later that no case changed. */
export function sealCases(file: unknown) {
  const { salt, cases } = sealedPuzzle.parse(file);
  const sealed = JSON.stringify([salt, ...cases.map(({ id, situation, target }) => [id, situation, target])]);
  return createHash("sha256").update(sealed).digest("hex");
}

/** Reads everything in the private folder. A clone without one has nothing to search for. */
function readPrivate(folder: string, seals: Places["seals"]): Private {
  const all: Private = { texts: [], caseIds: [], problems: [] };
  if (!existsSync(folder)) return all;

  for (const path of [...Object.keys(seals).map((name) => `puzzles/${name}.json`), "readings"]) {
    if (!existsSync(join(folder, path))) all.problems.push(`private/${path} is missing`);
  }

  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
  for (const path of files) {
    const name = `private/${path}`;
    const content = readFileSync(join(folder, path), "utf8");
    if (!path.endsWith(".json")) {
      all.texts.push(...content.split("\n").flatMap((text, i) => searchable({ label: `${name} line ${i + 1}`, text })));
      continue;
    }
    // Errors from parsing quote the file, so report only its name.
    let value: unknown;
    try {
      value = JSON.parse(content);
    } catch {
      all.problems.push(`${name} isn't valid JSON`);
      continue;
    }
    const puzzleName = path.match(/^puzzles\/(.+)\.json$/)?.[1];
    if (puzzleName) addPuzzle(all, name, value, seals[puzzleName]);
    else all.texts.push(...strings(value, name));
  }
  return all;
}

function addPuzzle(all: Private, name: string, value: unknown, seal: string | undefined) {
  try {
    const { salt, ...puzzle } = sealedPuzzle.parse(value);
    const texts = puzzleSecrets(puzzle);
    if (salt) texts.push({ label: "salt", text: salt });
    all.texts.push(...texts.map(({ label, text }) => ({ label: `${name} ${label}`, text })).flatMap((secret) => [secret, ...searchable(secret)]));
    all.caseIds.push(...puzzle.cases.map(({ id }) => id));
    if (!seal) return;
    all.problems.push(...checkPuzzle(puzzle).map((problem) => `${name}: ${problem}`));
    if (sealCases(value) !== seal) all.problems.push(`The cases in ${name} have changed since they were sealed`);
  } catch {
    all.problems.push(`${name} isn't a valid puzzle`);
  }
}

/** Every text in a JSON value that is worth searching for. */
function strings(value: unknown, label: string, key = ""): LabeledText[] {
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([childKey, child]) => strings(child, `${label} ${childKey}`, childKey));
  }
  if (typeof value !== "string") return [];
  const secret = { label, text: value };
  if (key === "rule") return [secret, ...searchable(secret)];
  // `covers` can be a short category name that public docs use too.
  return searchable(secret, key === "covers" ? 20 : undefined);
}

/** A text whole and by sentence, leaving out IDs and short phrases that are too common to search for. */
function searchable({ label, text }: LabeledText, minimumLetters = 15): LabeledText[] {
  return [text, ...text.split(/(?<=[.!?]["'”’)]?)\s+|\n/)]
    .filter((sentence) => plain(sentence).length >= minimumLetters)
    .map((sentence) => ({ label, text: sentence }));
}

/** Whether a private case ID appears close to a verdict, in either order. */
function listsVerdicts(text: string, caseIds: string[]) {
  if (caseIds.length === 0) return false;
  const id = `\\b(?:${caseIds.map((caseId) => caseId.replace(/\W/g, "\\$&")).join("|")})\\b`;
  const verdict = `\\b(?:${verdictSchema.options.join("|")})\\b`;
  // UTF-16 text read as UTF-8 has an empty character between letters.
  return new RegExp(`${id}[^]{0,80}?${verdict}|${verdict}[^]{0,80}?${id}`, "i").test(text.replaceAll("\0", ""));
}
