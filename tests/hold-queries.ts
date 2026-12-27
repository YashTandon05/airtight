import { Client } from "pg";
import { expect, onTestFinished, vi } from "vitest";

/** Wait for real Postgres requests to reach the lock before advancing the clock. */
export async function holdQueries(sql: string) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  onTestFinished(() => client.end());
  await client.query(`begin; ${sql}`);
  async function waiting() {
    const result = await client.query(
      "select distinct pid from pg_locks where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))",
    );
    return result.rowCount;
  }
  return {
    client, waiting,
    waitFor: (count: number) => vi.waitFor(async () => expect(await waiting()).toBe(count), { timeout: 5000 }),
    release: () => client.query("commit"),
  };
}
