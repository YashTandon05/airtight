import { cpSync, existsSync } from "node:fs";

/** Completes the folder of files for a host. Next leaves out what the browser loads, because a host serves that separately. */
export default () => {
  if (!existsSync(".next/standalone/server.js")) throw new Error("Run `npm run build` first.");
  cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
};
