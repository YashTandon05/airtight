import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "app/**/*.test.ts", "scripts/**/*.test.ts"],
    // Starting an in-memory Postgres is slow on a busy machine.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    setupFiles: ["tests/database.ts"],
    // Tests use the public puzzle, even on a machine that has the private one.
    env: { AIRTIGHT_PUZZLE_FILE: "puzzles/practice-umbrellas.json", DATABASE_URL: "", OPENAI_API_KEY: "", AIRTIGHT_PGDATA: "memory://", AIRTIGHT_REAL_PLAYERS: "" },
  },
});
