import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite loads its Postgres WASM and data files from its own package.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default config;
