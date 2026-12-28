// Gives the database in DATABASE_URL this version's tables: `npm run apply:schema`. It applies everything or nothing and keeps
// what's saved.
import { readFileSync } from "node:fs";
import { transaction } from "../src/server/postgres.ts";

try {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL first. The local database applies the schema by itself.");
  await transaction(async (db) => {
    await db.query("set local lock_timeout = '5s'"); // Give up instead of holding players back behind a busy table.
    await db.query(readFileSync("src/server/schema.sql", "utf8"));
  });
  // An idle database connection would keep the program open for ten more seconds.
  process.stdout.write("The database has this version's tables.\n", () => process.exit());
} catch (error) {
  const { message, code } = error as NodeJS.ErrnoException;
  console.error(message || code);
  process.exit(1);
}
