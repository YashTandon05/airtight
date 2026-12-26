import { readFileSync } from "node:fs";

/** Reads a page for people who read rules on this computer. They share their styles and their guide. */
export function localPage(page: URL) {
  return readFileSync(page, "utf8")
    .replace(/<!-- include (\S+) -->/g, (_, file) => readFileSync(new URL(file, import.meta.url), "utf8").trimEnd());
}

/** What one of those pages sent, or undefined if it isn't JSON. */
export function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}
