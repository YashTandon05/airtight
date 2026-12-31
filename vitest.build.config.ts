import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/*.test.ts"],
    globalSetup: "tests/deployed-files.ts",
    // Playwright gives each step 30 seconds. Waiting longer lets it say which step failed.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Every puzzle's checks start a server. Five starting at once took 11 seconds each, and three took 7.
    maxConcurrency: 3,
  },
});
