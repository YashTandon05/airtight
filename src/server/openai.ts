import { z } from "zod";
import { isPlainText } from "../game/rule.ts";
import { answerSchema } from "../game/score.ts";
import { paidJudge, type JudgeInput } from "./judge.ts";
import { MAX_INPUT_BYTES, mostItCosts } from "./spending.ts";

// Standard short-context text, global processing. https://developers.openai.com/api/docs/pricing
export const prices = {
  "gpt-6-luna": { input: 0.10, output: 0.50 },
  "gpt-6.1-terra": { input: 1, output: 5 },
  "gpt-6.2-sol": { input: 2, output: 10 },
};
export type Model = keyof typeof prices;

const format = {
  type: "json_schema", name: "judgment", strict: true,
  schema: z.toJSONSchema(answerSchema, { target: "draft-7" }),
};

const maxOutputTokens = 3000;
export const settings = {
  text: { format }, max_output_tokens: maxOutputTokens, reasoning: { effort: "low" },
  service_tier: "default", store: false,
  // Explicit mode without breakpoints disables both cache reads and paid writes.
  prompt_cache_options: { mode: "explicit" },
};

export function prepare(model: Model, { instructions, ...facts }: JudgeInput) {
  // Measure the exact serialized body that goes over the wire, schema included.
  const input = JSON.stringify({ model, instructions, input: JSON.stringify(facts), ...settings });
  return { model, input, maxOutputTokens };
}

/** Without the future puzzle, allow for the largest request the guard accepts. */
export function readingBound(model: Model, facts?: JudgeInput) {
  const request = facts ? prepare(model, facts) : { model, input: " ".repeat(MAX_INPUT_BYTES), maxOutputTokens };
  const bound = mostItCosts(prices, request);
  if ("reason" in bound) throw new Error(`Cannot bound this reading (${bound.reason})`);
  return bound.most;
}

const completed = z.object({
  status: z.literal("completed"),
  output: z.array(z.union([
    z.object({ type: z.literal("reasoning") }),
    z.object({
      type: z.literal("message"), role: z.literal("assistant"),
      content: z.tuple([z.object({ type: z.literal("output_text"), text: z.string() })]),
    }),
  ])),
});

// Check the actual reply independently of what we asked for. Only short,
// plain explanations should reach players or be saved for reuse and review.
const modelVerdict = answerSchema.shape.verdicts.element.strict().refine(({ reason }) =>
  reason.length <= 400 && isPlainText(reason) && !/\b(?:https?:\/\/|www\.)/i.test(reason),
);
const modelAnswer = z.strictObject({ verdicts: z.array(modelVerdict) });

export function checkOpenAIAccess(key: string | undefined, transport = fetch): asserts key is string {
  if (!key?.trim()) throw new Error("Missing OPENAI_API_KEY");
  if (transport === fetch && !process.env.DATABASE_URL?.trim()) throw new Error("Missing shared DATABASE_URL");
}

export function openAIJudge(model: Model, key: string, transport = fetch, holdoutMicrodollars = 0) {
  checkOpenAIAccess(key, transport);
  return paidJudge({
    prices,
    async send({ input }, callId) {
      const response = await transport("https://api.openai.com/v1/responses", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(55_000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "X-Client-Request-Id": callId },
        body: input,
      });
      const httpStatus = response.status;
      const data = await response.json().catch(() => undefined);
      // The bill is independent of HTTP status and of the validity of the answer.
      const details = data?.usage?.input_tokens_details;
      if (details?.cache_write_tokens || details?.cached_tokens ||
          (data?.service_tier && data.service_tier !== "default") ||
          (data?.model !== undefined && data.model !== model)) {
        return { httpStatus }; // Different pricing. Leave the reservation for reconciliation.
      }
      const usage = { inputTokens: data?.usage?.input_tokens, outputTokens: data?.usage?.output_tokens };
      const result = completed.safeParse(data);
      if (!response.ok || !result.success) return { usage, httpStatus };
      const messages = result.data.output.filter((item) => item.type === "message");
      if (messages.length !== 1) return { usage };
      try {
        const answer = modelAnswer.parse(JSON.parse(messages[0].content[0].text));
        return { usage, servedModel: data.model, answer };
      } catch {
        return { usage };
      }
    },
  }, (input) => prepare(model, input), holdoutMicrodollars);
}
