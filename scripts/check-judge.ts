// Offline only. Always use a disposable ledger, even in a checkout configured for live play.
import { transaction } from "../src/server/postgres.ts";
import { rehearse, summary } from "./judge-examples.ts";

process.env.DATABASE_URL = "";
process.env.AIRTIGHT_PGDATA = "memory://";
await transaction((db) => db.query("insert into ledger default values"));

const report = await rehearse();
console.log(summary(report));
if (process.argv.includes("--request")) {
  const { input, ...settings } = report.sampleRequest;
  console.log("\nSynthetic request (input decoded from JSON)");
  // oxlint-disable-next-line no-restricted-properties -- This program wrote it.
  console.log(JSON.stringify({ ...settings, input: JSON.parse(input) }, null, 2));
}
