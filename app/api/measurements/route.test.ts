import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, test } from "vitest";
import practice from "../../../puzzles/practice-umbrellas.json" with { type: "json" };
import { openGame } from "../../../src/server/game.ts";
import { measurements } from "../../../src/server/measurements.ts";
import { origin, play } from "../../../tests/play.ts";
import { POST } from "./route.ts";

test("only a guest's own page can record a measurement, and it can't carry any words", async () => {
  const guest = randomUUID();
  const { gameId } = await openGame(guest);
  const submissionId = randomUUID();
  const { rule } = practice.examples[1];
  expect((await play(gameId, guest, { submissionId, rule })).status).toBe(200);

  const post = async (body: object, headers = {}) => (await POST(new NextRequest(`${origin}/api/measurements`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: `airtight-guest=${guest}`, ...headers },
    body: JSON.stringify(body),
  }))).status;
  const timing = { submissionId, feedbackMs: 6500 };
  const recorded = async () => (await measurements()).days[0].fresh_feedback_ms;

  expect(await post(timing, { origin: "https://other.example" })).toBe(403);
  expect(await post(timing, { cookie: "" })).toBe(400);
  const link = `${origin}/#result=${randomUUID()}`;
  for (const body of [
    { ...timing, rule }, { copiedLink: link }, { copiedLink: randomUUID(), link }, {},
    { submissionId }, { ...timing, feedbackMs: -1 }, { ...timing, feedbackMs: 6.5 }, { ...timing, feedbackMs: 2 ** 31 },
  ]) expect(await post(body)).toBe(400);
  expect(await recorded()).toEqual([]);

  expect(await post(timing)).toBe(204);
  expect(await recorded()).toEqual([6500]);
});
