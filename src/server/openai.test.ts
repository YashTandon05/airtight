import { beforeEach, expect, test, vi } from "vitest";
import { answer, numberedCases } from "../../scripts/judge-examples.ts";
import { openAIJudge } from "./openai.ts";
import { transaction } from "./postgres.ts";
import { budgetLeft } from "./spending.ts";

const puzzle = { setting: "A study room", goal: "Private goal", cases: numberedCases("1", "3", "5", "7", "9") };
const rule = "Leave after half an hour.";
const usage = { input_tokens: 900, output_tokens: 700, output_tokens_details: { reasoning_tokens: 200 } };
const output = [
  { type: "reasoning", summary: [] },
  { type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(answer("1")) }] },
];

beforeEach(async () => {
  await transaction(async (db) => {
    await db.query("truncate ledger, paid_calls");
    await db.query("insert into ledger default values");
  });
});

test.each([
  { model: "gpt-6.1-terra", input: 1, output: 5, charge: 4_400 },
  { model: "gpt-6.2-sol", input: 2, output: 10, charge: 8_800 },
] as const)("$model reserves the entire request, including the schema and reasoning", async (rate) => {
  const requests: Request[] = [];
  let available = 0;
  const judge = openAIJudge(rate.model, "test-key", async (url, init) => {
    requests.push(new Request(url, init));
    available = await budgetLeft("testing");
    return Response.json({ model: rate.model, status: "completed", output, usage });
  });
  const result = await judge.fresh(puzzle, rule);
  expect(requests).toHaveLength(1);
  const [request] = requests;
  expect(request.url).toBe("https://api.openai.com/v1/responses");
  expect(request.method).toBe("POST");
  expect(request.redirect).toBe("error");
  expect(request.headers.get("authorization")).toBe("Bearer test-key");
  const body = await request.text();
  const { input, instructions, text, ...settings } = JSON.parse(body);
  expect(JSON.parse(input)).toEqual({
    setting: puzzle.setting, rule, cases: puzzle.cases.map(({ id, situation }) => ({ id, situation })),
  });
  expect(instructions).toContain("Missing facts alone");
  expect(body).not.toContain(puzzle.goal);
  expect(text.format).toMatchObject({ type: "json_schema", strict: true, schema: { required: ["verdicts"] } });
  expect(settings).toEqual({
    model: rate.model, service_tier: "default", max_output_tokens: 3000, store: false,
    prompt_cache_options: { mode: "explicit" }, reasoning: { effort: "low" },
  });
  expect(5_000_000 - available).toBe((Buffer.byteLength(body) + 500) * rate.input + 3000 * rate.output);
  expect(result).toMatchObject({ status: "settled", charged: rate.charge, reply: { answer: answer("1") } });
  expect(await budgetLeft("testing")).toBe(5_000_000 - rate.charge);
  expect(await budgetLeft("play")).toBe(15_000_000);
});

test.each([
  ["HTTP failure", { status: "failed", error: { message: rule } }, 500],
  ["incomplete response even with readable JSON", { status: "incomplete", output }, 200],
  ["refusal", { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: rule }] }] }, 200],
  ["broken JSON", { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "{" }] }] }, 200],
  ["ambiguous answer", { status: "completed", output: [...output, output[1]] }, 200],
] as const)("%s still settles usage once without a score or retry", async (_, body, status) => {
  let attempts = 0;
  const judge = openAIJudge("gpt-6-luna", "test-key", async () => {
    attempts++;
    return Response.json({ ...body, usage }, { status });
  });
  const result = await judge.fresh(puzzle, rule);
  expect(attempts).toBe(1);
  expect(result).toMatchObject({ status: "settled", charged: 440 });
  expect(result).not.toHaveProperty("reply.answer");
  expect(JSON.stringify(result)).not.toContain(rule);
  expect(await budgetLeft("testing")).toBe(4_999_560);
});

function withLastVerdict(fields: object) {
  const reading = answer();
  Object.assign(reading.verdicts.at(-1)!, fields);
  return reading;
}

test.each([
  ["extra answer fields", { ...answer(), score: 10 }],
  ["extra verdict fields", withLastVerdict({ target: "allowed" })],
  ["markup", withLastVerdict({ reason: "<b>Allowed</b>" })],
  ["hidden controls", withLastVerdict({ reason: "Allowed\u202e." })],
  ["external links", withLastVerdict({ reason: "Visit https://example.org." })],
  ["long reasons", withLastVerdict({ reason: "x".repeat(401) })],
])("the provider cannot include %s in a judgment", async (_, reply) => {
  const message = { type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(reply) }] };
  const judge = openAIJudge("gpt-6.1-terra", "test-key", async () =>
    Response.json({ status: "completed", output: [message], usage }));
  const result = await judge.fresh(puzzle, rule);
  expect(result).toMatchObject({ status: "settled", charged: 4_400 });
  expect(result).not.toHaveProperty("reply.answer");
});

test.each([
  { usage: undefined },
  { usage: { ...usage, input_tokens_details: { cache_write_tokens: 800 } } },
  { usage, service_tier: "priority" },
  { usage, model: "other-model" },
  { usage, model: "gpt-6-luna-unpriced" },
])("an uncertain bill holds the reservation without another attempt", async (fields) => {
  let attempts = 0;
  const judge = openAIJudge("gpt-6-luna", "test-key", async () => {
    attempts++;
    return Response.json({ status: "completed", output, ...fields });
  });
  const result = await judge.fresh(puzzle, rule);
  expect(result).toMatchObject({ status: "unconfirmed", callId: expect.any(String) });
  expect(await budgetLeft("testing")).toBeLessThan(4_998_500);
  expect(attempts).toBe(1);
});

test("the network judge cannot fall back to a disposable ledger or an empty key", () => {
  try {
    vi.stubEnv("DATABASE_URL", "");
    expect(() => openAIJudge("gpt-6-luna", "test-key")).toThrow(/DATABASE_URL/);
    vi.stubEnv("DATABASE_URL", "postgres://unused");
    expect(() => openAIJudge("gpt-6-luna", " ")).toThrow(/OPENAI_API_KEY/);
  } finally {
    vi.unstubAllEnvs();
  }
});
