import { AsyncLocalStorage } from "node:async_hooks";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { QueryResultRow } from "pg";

export type Connection = {
  query<T extends QueryResultRow>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
};

async function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(process.env.AIRTIGHT_PGDATA || ".airtight");
    await db.exec(await readFile(join(process.cwd(), "src/server/schema.sql"), "utf8"));
    return db;
  }

  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString });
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
  const db = await (server.airtightDb ??= connect());
  return inTransaction.run(true, () => db.transaction(run));
}
