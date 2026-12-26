// Runs a script with a real Postgres server, where requests really collide. Uses TEST_DATABASE_URL or starts a temporary one.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, globSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

if (process.env.TEST_DATABASE_URL) process.exit(run(process.env.TEST_DATABASE_URL));

// The installers for Windows and Debian leave initdb off the PATH.
const installed = globSync(["C:/Program Files/PostgreSQL/*/bin", "/usr/lib/postgresql/*/bin"]);
const bin = [...(process.env.PATH ?? "").split(delimiter), ...installed]
  .find((folder) => existsSync(join(folder, "initdb")) || existsSync(join(folder, "initdb.exe")));
if (!bin) {
  console.error("Install PostgreSQL first, or set TEST_DATABASE_URL to a server you already have.");
  process.exit(1);
}

function postgres(program: string, ...args: string[]) {
  const { status, error } = spawnSync(join(bin!, program), args, { stdio: "ignore" });
  if (status !== 0) throw new Error(`${program} ${args[0]} failed`, { cause: error });
}

const data = mkdtempSync(join(tmpdir(), "airtight-postgres-"));
const port = await freePort();
process.on("SIGINT", () => {}); // Ctrl+C ends the tests. Stay long enough to remove the server.
try {
  postgres("initdb", "--no-sync", "-D", data, "-U", "airtight", "-A", "trust", "-E", "UTF8");
  // Nothing here outlives the run, so skip the waits that protect data from a crash.
  appendFileSync(join(data, "postgresql.conf"), [
    "", `port = ${port}`, "listen_addresses = '127.0.0.1'", "unix_socket_directories = ''",
    "fsync = off", "synchronous_commit = off", "full_page_writes = off", "",
  ].join("\n"));
  postgres("pg_ctl", "start", "-w", "-D", data, "-l", join(data, "server.log"));
  process.exitCode = run(`postgres://airtight@127.0.0.1:${port}/postgres`);
} finally {
  if (existsSync(join(data, "postmaster.pid"))) postgres("pg_ctl", "stop", "-m", "immediate", "-w", "-D", data);
  rmSync(data, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
}

function run(TEST_DATABASE_URL: string) {
  const { status } = spawnSync(process.execPath, process.argv.slice(2), { stdio: "inherit", env: { ...process.env, TEST_DATABASE_URL } });
  return status ?? 1;
}

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}
