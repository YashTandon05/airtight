import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "app/**/*.test.ts"],
    // Tests use the public puzzle, even on a machine that has the private one.
    env: { AIRTIGHT_PUZZLE_FILE: "puzzles/practice-umbrellas.json", DATABASE_URL: "", AIRTIGHT_PGDATA: "memory://" },
  },
});
