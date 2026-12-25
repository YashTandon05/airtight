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

export async function transaction<T>(run: (client: Connection) => Promise<T>): Promise<T> {
  const db = await (server.airtightDb ??= connect());
  return db.transaction(run);
}
