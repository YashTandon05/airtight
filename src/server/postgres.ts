import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { DatabaseError, QueryResultRow } from "pg";

export type Connection = {
  query<T extends QueryResultRow>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
};

const localFolder = () => process.env.AIRTIGHT_PGDATA || ".airtight";

async function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(localFolder());
    await db.exec(await readFile(join(process.cwd(), "src/server/schema.sql"), "utf8"));
    return db;
  }

  const { Pool } = await import("pg");
  const { attachDatabasePool } = await import("@vercel/functions/db-connections");
  // Neon's address asks for `require`. From version 9, `pg` would no longer check the certificate for that.
  const pool = new Pool({ connectionString: connectionString.replace("sslmode=require", "sslmode=verify-full") });
  // The pool replaces a lost connection by itself. Without a listener, losing one would stop the program.
  pool.on("error", () => {}).on("connect", (client) => client.on("error", () => {}));
  // Vercel pauses an idle program, timers included. This closes idle connections first, so no request gets a dead one later.
  attachDatabasePool(pool);
  return {
    close: () => pool.end(),
    async transaction<T>(run: (client: Connection) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await run(client);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

/** Two programs with the local database open would lose each other's changes without an error, so let only one in. */
function claimLocalDatabase() {
  const folder = localFolder();
  if (process.env.DATABASE_URL || folder.startsWith("memory://")) return;
  const file = join(folder, "airtight.pid");
  if (existsSync(file)) {
    const holder = Number(readFileSync(file, "utf8"));
    if (holder !== process.pid && isRunning(holder)) {
      throw new Error(
        `The local database in ${folder} is open in another program (process ${holder}). `
        + `Stop that one first. If nothing else is running, delete ${file}.`,
      );
    }
    rmSync(file); // Its program was killed before it could do this.
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, String(process.pid), { flag: "wx" }); // Fails if another program got here first.
  process.once("exit", () => rmSync(file, { force: true }));
}

function isRunning(pid: number) {
  try {
    return process.kill(pid, 0); // Signal 0 only asks whether the process exists.
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

// Next can load the page and the route in separate module graphs. Share one
// connection pool (or one local Postgres instance), including during hot reload.
const server = globalThis as typeof globalThis & { airtightDb?: ReturnType<typeof connect> };

const inTransaction = new AsyncLocalStorage<true>();

/**
 * Runs everything in `run` or nothing. Opening another inside it throws, because
 * PGlite would wait forever and a real server would commit the two separately.
 */
export async function transaction<T>(run: (client: Connection) => Promise<T>): Promise<T> {
  if (inTransaction.getStore()) throw new Error("Already in a transaction. Pass its connection instead.");
  if (!server.airtightDb) claimLocalDatabase(); // If it refuses, the next request asks again.
  try {
    const db = await (server.airtightDb ??= connect());
    return await inTransaction.run(true, () => db.transaction(run));
  } catch (error) {
    throw error instanceof Error && "severity" in error ? withoutValues(error as DatabaseError) : error;
  }
}

/** Even the first line of a Postgres error can quote a parameter. Rebuild the stack without it. */
function withoutValues({ code, table, constraint }: DatabaseError) {
  const message = constraint
    ? `Write violates ${code === "23514" ? "check " : ""}constraint "${constraint}"`
    : `Postgres error ${code}`;
  // It couldn't find a column or a table.
  const hint = code === "42703" || code === "42P01" ? ". If this database is older than this version, run `npm run apply:schema`." : "";
  return Object.assign(new Error(message + hint), { code, table, constraint });
}
