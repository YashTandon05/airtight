import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { afterAll } from "vitest";

// Each test file gets an empty database. PGlite runs one transaction at a time,
// so set TEST_DATABASE_URL to race real connections. That server's existing
// tables stay untouched, because each file works in a schema of its own.
const server = process.env.TEST_DATABASE_URL;
if (server) {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(server);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const client = new Client({ connectionString: url.href });
  await client.connect();
  await client.query(`create schema ${schema}`);
  await client.query(readFileSync("src/server/schema.sql", "utf8"));
  afterAll(async () => {
    await client.query(`drop schema ${schema} cascade`);
    await client.end();
  });
  process.env.DATABASE_URL = url.href;
}
