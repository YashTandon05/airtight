import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished, vi } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };

/** Show a different subject on the rendered page without needing any private puzzles. */
export function usePracticeSubject(title: string) {
  const folder = mkdtempSync(join(tmpdir(), "airtight-"));
  onTestFinished(() => {
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true });
  });
  const file = join(folder, "practice.json");
  writeFileSync(file, JSON.stringify({ ...practice, id: `${practice.id} ${title}`, title }));
  vi.stubEnv("AIRTIGHT_PUZZLE_FILE", file);
}
