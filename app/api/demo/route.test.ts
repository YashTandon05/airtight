import { expect, test } from "vitest";
import { POST } from "./route.ts";

function choose(body: string) {
  return POST(new Request("http://localhost/api/demo", { method: "POST", body }));
}

test("choosing an example returns its score and one reason for each kind of miss, and nothing else", async () => {
  const response = await choose(JSON.stringify({ exampleId: "b" }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    score: 7,
    allowedInError: {
      situation: "Mia takes an umbrella and keeps it at home for good.",
      reason: "Mia takes only one and never gives or sells it. The rule doesn't say to bring it back.",
    },
    bannedInError: {
      situation: "Ana takes two umbrellas, one for Ana and one to hold over a friend. Ana brings both back the next morning.",
      reason: "Ana takes two umbrellas. The rule allows only one.",
    },
  });
});

test("an unknown example has no score", async () => {
  const response = await choose(JSON.stringify({ exampleId: "z" }));
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "That example isn't in this puzzle." });
});

test.each(["", "null", "{}", '{"exampleId":7}'])("the malformed request %j is refused", async (body) => {
  const response = await choose(body);
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Choose one example." });
});
