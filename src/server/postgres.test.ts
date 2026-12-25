import { expect, test } from "vitest";
import { transaction } from "./postgres.ts";

test("a transaction inside another fails at once instead of waiting forever", async () => {
  await expect(transaction(() => transaction(async () => "inner"))).rejects.toThrow("Already in a transaction");
  expect(await transaction(async () => "next")).toBe("next");
});
