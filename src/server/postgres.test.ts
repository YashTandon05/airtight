import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { inspect } from "node:util";
import { Client } from "pg";
import { expect, onTestFinished, test, vi } from "vitest";
import { transaction, type Connection } from "./postgres.ts";

test("a transaction inside another fails at once instead of waiting forever", async () => {
  await expect(transaction(() => transaction(async () => "inner"))).rejects.toThrow("Already in a transaction");
  expect(await transaction(async () => "next")).toBe("next");
});

test("a database error that quotes a parameter exposes only the code in its trace", async () => {
  const error = await transaction((db) => db.query("select $1::int", ["A cobalt umbrella."])).catch((error) => error);
  expect(error).toMatchObject({ code: "22P02" });
  expect(inspect(error, { depth: Infinity, showHidden: true })).not.toContain("cobalt");
});

test.runIf(process.env.TEST_DATABASE_URL).each(["idle", "in use"])("losing a connection that's %s doesn't stop the program", async (when) => {
  const database = new Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  onTestFinished(() => database.end());
  const drop = (pid: number) => database.query("select pg_terminate_backend($1)", [pid]);
  const connection = (use = async (_: Connection, __: number) => {}) => transaction(async (db) => {
    const { rows: [{ pid }] } = await db.query<{ pid: number }>("select pg_backend_pid() as pid");
    await use(db, pid);
    return pid;
  });
  if (when === "idle") await drop(await connection());
  else await expect(connection(async (db, pid) => void (await drop(pid), await db.query("select pg_sleep(5)")))).rejects.toThrow();
  await vi.waitFor(() => connection()); // The next request gets another one.
});

test.runIf(process.env.TEST_DATABASE_URL)("on Vercel, a request keeps the server awake until its idle connection has closed", async () => {
  const waitUntil = vi.fn<(closed: Promise<unknown>) => void>();
  vi.stubEnv("VERCEL_URL", "airtight.example").stubEnv("VERCEL_REGION", "cle1");
  vi.stubGlobal(Symbol.for("@vercel/request-context"), { get: () => ({ waitUntil }) });
  onTestFinished(() => void vi.unstubAllGlobals().unstubAllEnvs());
  await transaction((db) => db.query("select 1"));
  expect(waitUntil).toHaveBeenCalledOnce();
});

test("an address like Neon's, which asks for SSL, gives the driver nothing to warn about", () => {
  const program = `
    import { transaction } from "./src/server/postgres.ts";
    await transaction(async () => {}).catch(({ code }) => console.log(code));
    process.exit();
  `;
  const { stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "--eval", program], {
    encoding: "utf8", env: { ...process.env, DATABASE_URL: "postgres://nobody@127.0.0.1:1/nowhere?sslmode=require" },
  });
  expect({ stdout, stderr }).toEqual({ stdout: "ECONNREFUSED\n", stderr: "" });
});

test("a second program is refused the local database until the first one stops, then finds everything it saved", async () => {
  const folder = mkdtempSync(join(tmpdir(), "airtight-local-"));
  // Saves a row in the local database at the start, and another for each line it reads.
  const program = `
    import { createInterface } from "node:readline";
    import { transaction } from "./src/server/postgres.ts";
    const count = () => transaction(async (db) => {
      await db.query("insert into puzzles values (gen_random_uuid(), '{}')");
      return (await db.query("select count(*)::int as saved from puzzles")).rows[0].saved;
    });
    const attempt = () => count().then((saved) => console.log("saved " + saved), ({ message }) => console.log(message));
    await attempt();
    for await (const line of createInterface({ input: process.stdin })) await attempt();
  `;
  const programs: ChildProcess[] = [];
  const start = () => {
    const child = spawn(process.execPath, ["--input-type=module", "--eval", program], {
      env: { ...process.env, DATABASE_URL: "", AIRTIGHT_PGDATA: folder }, stdio: ["pipe", "pipe", "inherit"],
    });
    programs.push(child);
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    return { child, says: async () => (await lines.next()).value, again: () => child.stdin.write("\n") };
  };
  const stop = async (child: ChildProcess) => void (child.kill() && await once(child, "exit"));
  onTestFinished(async () => {
    await Promise.all(programs.map(stop));
    rmSync(folder, { recursive: true, maxRetries: 20, retryDelay: 100 });
  });

  const first = start();
  expect(await first.says()).toBe("saved 1");
  const second = start();
  expect(await second.says()).toMatch(/^The local database in .* is open in another program/);
  first.again();
  expect(await first.says()).toBe("saved 2");

  await stop(first.child); // Killed, so it had no chance to tidy up.
  second.again();
  expect(await second.says()).toBe("saved 3");
});
