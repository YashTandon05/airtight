import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

export default (phase: string): NextConfig => ({
  // Copies the files a host needs to `.next/standalone`, so the production tests can run without the rest. Vercel picks its own.
  output: phase === PHASE_PRODUCTION_BUILD && !process.env.VERCEL ? "standalone" : undefined,
  // Without this, a build in the main checkout would hand the host every private puzzle, reading and note. A host that had the
  // practice puzzle could open a day with it, and its answers are public.
  outputFileTracingExcludes: { "/*": ["./private/**/*", "./puzzles/**/*"] },
  // PGlite loads its Postgres WASM and data files from its own package.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Without this, a refresh that loses its connection reloads the whole page, and the browser's own error can replace the game.
  experimental: { useOffline: true },
});
