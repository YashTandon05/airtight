import { spawn } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

/** Serves the output of `next build` with one puzzle and an empty database. */
export async function startSite(puzzleFile: string, captureDiagnostics?: (text: string) => void, simulatedPlayDb?: string) {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  // Only what Node needs to run, so a provider key can't be in use.
  const { PATH, SystemRoot } = process.env;
  const preload = captureDiagnostics ? ["--require", "./tests/record-traces.cjs"] : [];
  if (simulatedPlayDb) preload.push("--require", "./tests/simulate-openai.cjs");
  const server = spawn(process.execPath, [...preload, "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: {
      PATH, SystemRoot, NODE_ENV: "production", AIRTIGHT_PUZZLE_FILE: puzzleFile,
      DATABASE_URL: simulatedPlayDb ?? "", OPENAI_API_KEY: simulatedPlayDb ? "practice-server-key" : "", AIRTIGHT_PGDATA: "memory://",
    },
    stdio: captureDiagnostics ? ["ignore", "pipe", "pipe"] : "ignore",
  });
  if (captureDiagnostics) {
    server.stdout!.setEncoding("utf8").on("data", captureDiagnostics);
    server.stderr!.setEncoding("utf8").on("data", captureDiagnostics);
  }
  const stop = () => void server.kill();
  const deadline = Date.now() + 25_000;
  while (!await fetch(origin).catch(() => undefined)) {
    if (server.exitCode !== null || Date.now() > deadline) {
      stop();
      throw new Error("The built site didn't start. Run `npm run build` first.");
    }
    await sleep(100);
  }
  return { origin, stop };
}

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}
