import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "app/**/*.test.ts", "scripts/**/*.test.ts"],
    // Only a test that hangs should get this far. On a busy machine a healthy one took 22 seconds.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    setupFiles: ["tests/database.ts"],
    // Tests use the public puzzle, even on a machine that has private ones. A test that plays those names them itself.
    env: { AIRTIGHT_PUZZLE_FILE: "puzzles/practice-umbrellas.json", DATABASE_URL: "", OPENAI_API_KEY: "", AIRTIGHT_PGDATA: "memory://", AIRTIGHT_REAL_PLAYERS: "" },
  },
});
