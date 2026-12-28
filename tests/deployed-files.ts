import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    /** The folder with only the files a host would get. */
    site: string;
  }
}

/** Copies the files for a host out of the repository. In there, Node would find a missing package in the folders above. */
export default function deployedFiles(project: TestProject) {
  if (!existsSync(".next/standalone/server.js")) throw new Error("Run `npm run build` first.");
  const site = mkdtempSync(join(tmpdir(), "airtight-site-"));
  copy(".next/standalone", site);
  copy(".next/static", join(site, ".next/static")); // Next leaves out what the browser loads, because a host serves that separately.
  project.provide("site", site);
  return () => rmSync(site, { recursive: true, maxRetries: 20, retryDelay: 100 });
}

/** Copies what a link points to, because the link could lead back into the repository. `cpSync` keeps the links inside folders. */
function copy(from: string, to: string) {
  if (!statSync(from).isDirectory()) return copyFileSync(from, to);
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) copy(join(from, name), join(to, name));
}
