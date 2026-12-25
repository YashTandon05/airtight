import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["tests/build.test.ts"], testTimeout: 20_000 } });
