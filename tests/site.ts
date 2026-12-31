import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { inject } from "vitest";

type Site = {
  /** Plays this puzzle from an empty database of its own. */
  puzzleFile?: string;
  /** Uses this database instead, puzzle and all, with OpenAI's replies simulated. */
  liveDatabase?: string;
  captureDiagnostics?: (text: string) => void;
};

/** Serves only the files `next build` picked for a host. */
export async function startSite({ puzzleFile, liveDatabase, captureDiagnostics }: Site) {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  // Only what Node needs to run, so a provider key can't be in use.
  const { PATH, SystemRoot } = process.env;
  const preload = captureDiagnostics ? ["--require", resolve("tests/record-traces.cjs")] : [];
  if (liveDatabase) preload.push("--require", resolve("tests/simulate-openai.cjs"));
  const server = spawn(process.execPath, [...preload, "server.js"], {
    cwd: inject("site"),
    env: {
      PATH, SystemRoot, NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: String(port),
      ...(liveDatabase
        ? { DATABASE_URL: liveDatabase, OPENAI_API_KEY: "practice-server-key" }
        // Empty settings also win over an `.env` file, which Next would have copied into the build.
        : { DATABASE_URL: "", OPENAI_API_KEY: "", AIRTIGHT_PUZZLE_FILE: resolve(puzzleFile!), AIRTIGHT_PGDATA: "memory://" }),
    },
    stdio: [...(captureDiagnostics ? ["ignore", "pipe", "pipe"] as const : ["ignore", "ignore", "ignore"] as const), "ipc"],
  });
  if (captureDiagnostics) {
    server.stdout!.setEncoding("utf8").on("data", captureDiagnostics);
    server.stderr!.setEncoding("utf8").on("data", captureDiagnostics);
  }
  const stop = () => void server.kill();
  /** With a live database, changes how OpenAI behaves and what time this server thinks it is. */
  const control = (change: { openAI?: "answer" | "fail" | "hold"; now?: string }) => {
    server.send(change);
    return once(server, "message");
  };
  const deadline = Date.now() + 25_000;
  while (!await fetch(origin).catch(() => undefined)) {
    if (server.exitCode !== null || Date.now() > deadline) {
      stop();
      throw new Error("The built site didn't start. Run `npm run build` first.");
    }
    await sleep(100);
  }
  return { origin, stop, control };
}

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}
