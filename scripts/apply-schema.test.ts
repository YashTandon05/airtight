import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import { measurements } from "../src/server/measurements.ts";
import { transaction } from "../src/server/postgres.ts";

const applySchema = (DATABASE_URL = "") =>
  spawnSync(process.execPath, ["scripts/apply-schema.ts"], { encoding: "utf8", env: { ...process.env, DATABASE_URL } });

test.runIf(process.env.TEST_DATABASE_URL).each(["alter table daily_games drop column rehearsal", "drop table daily_totals"])(
  "a database that's behind names the command that updates it, and the ledger survives (%s)",
  async (goBack) => {
    const ledger = () => transaction(async (db) => (await db.query("select * from ledger")).rows);
    await transaction((db) => db.query("insert into ledger default values on conflict do nothing"));
    const opened = await ledger();
    await transaction((db) => db.query(goBack));
    await expect(measurements()).rejects.toThrow("npm run apply:schema");

    expect(applySchema(process.env.DATABASE_URL)).toMatchObject({ status: 0, stderr: "" });
    expect(await measurements()).toEqual({ days: [], unmeasured: [] });
    expect(await ledger()).toEqual(opened);
  },
);

test("without a database to update, the command says so and fails", () => {
  expect(applySchema()).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("DATABASE_URL") });
});
