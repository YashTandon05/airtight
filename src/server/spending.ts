import { transaction, type Connection } from "./postgres.ts";

// Millionths of a dollar. Neither allowance resets, and only a new decision can raise one.
const ALLOWANCES = { testing: 5_000_000, play: 15_000_000 };
const TOTAL = 20_000_000;
export type Allowance = keyof typeof ALLOWANCES;

// The judge reads a rule and ten short cases, so a larger call is a mistake.
const MAX_INPUT_BYTES = 16_000;
const MAX_OUTPUT_TOKENS = 4_000;
// Room for the tokens a provider adds around the input.
const FRAMING_TOKENS = 500;

/** Dollars per million tokens, which is also millionths of a dollar per token. */
export type Price = { input: number; output: number };
export type Usage = { inputTokens: number; outputTokens: number };

/** `input` is the full text the model reads, including instructions and any answer schema. */
export type PaidRequest = { model: string; input: string; maxOutputTokens: number };

export type Provider<Reply extends { usage?: Usage }> = {
  prices: Record<string, Price>;
  /**
   * Makes one billable request. Turn off the client's own retries, because each
   * retry needs its own reservation. Return usage whenever the provider reports
   * it, even with an error or an incomplete answer. Throw if the bill is unknown.
   */
  send(request: PaidRequest): Promise<Reply>;
};

type Refusal = "too large" | "unknown price" | "no ledger" | "over budget";
export type Outcome<Reply> =
  | { status: "refused"; reason: Refusal }
  | { status: "settled"; reply: Reply }
  // Sent, but no bill was recorded. The full reservation stays until settle() records one.
  | { status: "unconfirmed"; callId: string; reply?: Reply; error?: unknown };

/** What can still be reserved, in millionths of a dollar. Nothing can without a ledger. */
export function budgetLeft(allowance: Allowance) {
  return transaction(async (db) => {
    const { rows: [ledger] } = await db.query("select 1 from ledger");
    return ledger ? remaining(db, allowance) : 0;
  });
}

/**
 * The only way to make a paid call. Commits the most it could cost before
 * sending it, so a crash or timeout can't lose track of the money.
 */
export async function dispatch<Reply extends { usage?: Usage }>(
  allowance: Allowance,
  provider: Provider<Reply>,
  // Copied on arrival, so what is sent is exactly what was measured.
  { model, input, maxOutputTokens }: PaidRequest,
): Promise<Outcome<Reply>> {
  // A token covers at least one byte, so the byte count bounds the input tokens.
  const inputBytes = Buffer.byteLength(input);
  if (inputBytes > MAX_INPUT_BYTES || !(maxOutputTokens > 0 && maxOutputTokens <= MAX_OUTPUT_TOKENS)) {
    return { status: "refused", reason: "too large" };
  }
  const price = provider.prices[model];
  if (!(price?.input > 0 && price.output > 0)) return { status: "refused", reason: "unknown price" };
  const most = cost(price, { inputTokens: inputBytes + FRAMING_TOKENS, outputTokens: maxOutputTokens });

  const reserved = await transaction(async (db): Promise<{ callId: string } | { reason: Refusal }> => {
    // Reservations queue on this row, so each one counts all the earlier ones.
    const { rows: [ledger] } = await db.query("select 1 from ledger for update");
    if (!ledger) return { reason: "no ledger" };
    if (most > await remaining(db, allowance)) return { reason: "over budget" };
    const { rows: [call] } = await db.query<{ callId: string }>(
      `insert into paid_calls (allowance, model, input_price, output_price, reserved)
       values ($1, $2, $3, $4, $5) returning id as "callId"`,
      [allowance, model, price.input, price.output, most],
    );
    return call;
  });
  if ("reason" in reserved) return { status: "refused", ...reserved };

  const { callId } = reserved;
  let reply: Reply | undefined;
  try {
    reply = await provider.send({ model, input, maxOutputTokens });
    if (!isKnown(reply.usage)) return { status: "unconfirmed", callId, reply };
    await settle(callId, reply.usage);
    return { status: "settled", reply };
  } catch (error) {
    return { status: "unconfirmed", callId, reply, error };
  }
}

/** Records the bill of a call that has ended. Returns false if no reservation is waiting under this ID. */
export async function settle(callId: string, usage: Usage): Promise<boolean> {
  if (!isKnown(usage)) throw new RangeError("Usage must be whole numbers of tokens");
  return transaction(async (db) => {
    const { rows: [price] } = await db.query<Price>(
      `select input_price as input, output_price as output from paid_calls
        where id = $1 and charged is null for update`,
      [callId],
    );
    if (!price) return false;
    await db.query("update paid_calls set charged = $2 where id = $1", [callId, cost(price, usage)]);
    return true;
  });
}

async function remaining(db: Connection, allowance: Allowance) {
  const { rows: [spent] } = await db.query<{ own: number; total: number }>(
    `select coalesce(sum(coalesce(charged, reserved)) filter (where allowance = $1), 0)::float8 as own,
            coalesce(sum(coalesce(charged, reserved)), 0)::float8 as total
       from paid_calls`,
    [allowance],
  );
  return Math.min(ALLOWANCES[allowance] - spent.own, TOTAL - spent.total);
}

/** Rounds up, so the ledger never records less than the provider charges. */
function cost(price: Price, { inputTokens, outputTokens }: Usage) {
  return Math.ceil(inputTokens * price.input + outputTokens * price.output);
}

function isKnown(usage: Usage | undefined): usage is Usage {
  return [usage?.inputTokens, usage?.outputTokens].every((tokens) => Number.isSafeInteger(tokens) && tokens! >= 0);
}
