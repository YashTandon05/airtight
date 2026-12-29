import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/*.test.ts"],
    globalSetup: "tests/deployed-files.ts",
    // Playwright gives each step 30 seconds. Waiting longer lets it say which step failed.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
