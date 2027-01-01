import { DailyReset, pacificDay, requireActiveGame } from "./daily.ts";
import { transaction, type Connection } from "./postgres.ts";

// Millionths of a dollar. Neither allowance resets, and only a new decision can raise one.
const ALLOWANCES = { testing: 5_000_000, play: 15_000_000 };
const TOTAL = 20_000_000;
export type Allowance = keyof typeof ALLOWANCES;

// Room for two full games in a minute and four a day behind one shared address.
const MINUTE_MS = 60_000;
const CALLS_PER_NETWORK_PER_MINUTE = 6;
const DAILY_CALLS_PER_NETWORK = 12;
const MAX_RUNNING = 8;
const MAX_STARTS_PER_MINUTE = 24;
const PLAY_PER_24_HOURS = 3_000_000; // $3 inside the existing $15, even across Pacific midnight.
/** Who a call is for. Play names the player's network, which has a daily limit. */
export type Payer = { allowance: "testing"; holdoutMicrodollars?: number } | { allowance: "play"; network: string };

// The judge reads a rule and ten short cases, so a larger call is a mistake.
export const MAX_INPUT_BYTES = 16_000;
const MAX_OUTPUT_TOKENS = 4_000;
// Room for the tokens a provider adds around the input.
const FRAMING_TOKENS = 500;
// How long to wait for an answer. After that nobody knows the bill.
const TIME_LIMIT_MS = 60_000;
const RESERVATION_TIMEOUT_MS = 15_000;
class ReservationExpired extends Error {}
/** Long enough for any call to end and its result to be saved, unless the server crashed. */
export const CALL_ENDS_WITHIN_MS = TIME_LIMIT_MS + RESERVATION_TIMEOUT_MS;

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
  send(request: PaidRequest, callId: string): Promise<Reply>;
};

type RefusalReason = "too large" | "unknown price" | "no ledger" | "over budget" | "too many calls" | "slow down" | "play paused" | "game ended";
export type Outcome<Reply> =
  | { status: "refused"; reason: RefusalReason }
  | { status: "settled"; reply: Reply; charged: number; exceededBound?: true }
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
 * Whether an allowance can never cover this request again, unless a person raises
 * it or settles an old call. A running call may still give back part of what it holds.
 */
export async function isSpent(allowance: Allowance, prices: Record<string, Price>, request: PaidRequest) {
  const bound = mostItCosts(prices, request);
  if ("reason" in bound) return false;
  return transaction(async (db) => {
    const { rows: [ledger] } = await db.query("select 1 from ledger");
    const running = new Date(Date.now() - CALL_ENDS_WITHIN_MS);
    return !!ledger && bound.most > await remaining(db, allowance, running);
  });
}

/**
 * The only way to make a paid call. Commits the most it could cost before
 * sending it, so a crash or timeout can't lose track of the money.
 */
export async function dispatch<Reply extends { usage?: Usage }>(
  payer: Payer,
  provider: Provider<Reply>,
  // Copied on arrival, so what is sent is exactly what was measured.
  { model, input, maxOutputTokens }: PaidRequest,
  resetAt?: number,
): Promise<Outcome<Reply>> {
  const bound = mostItCosts(provider.prices, { model, input, maxOutputTokens });
  if ("reason" in bound) return { status: "refused", ...bound };
  const { price, most } = bound;
  const sendBy = Date.now() + RESERVATION_TIMEOUT_MS;

  const reserved = await transaction(async (db): Promise<{ callId: string } | { reason: RefusalReason }> => {
    // Reservations queue on this row, so each one counts all the earlier ones.
    const { rows: [ledger] } = await db.query("select 1 from ledger for update");
    if (!ledger) return { reason: "no ledger" };
    // Check the holdout under the same lock, even if another experiment spent since planning.
    const keep = payer.allowance === "testing" ? payer.holdoutMicrodollars ?? 0 : 0;
    if (!Number.isSafeInteger(keep) || keep < 0 || most + keep > await remaining(db, payer.allowance)) {
      return { reason: "over budget" };
    }
    const start = new Date();
    if (payer.allowance === "play") {
      const reason = await countCall(db, payer.network, start, most);
      if (reason) return { reason };
    }
    const { rows: [call] } = await db.query<{ callId: string }>(
      `insert into paid_calls (allowance, model, input_price, output_price, reserved, reserved_at)
       values ($1, $2, $3, $4, $5, $6) returning id as "callId"`,
      [payer.allowance, model, price.input, price.output, most, start],
    );
    // Any of these writes can block. Roll back both the network count and the reservation together.
    if (resetAt !== undefined) requireActiveGame(resetAt);
    if (Date.now() >= sendBy) throw new ReservationExpired();
    return call;
  }).catch((error) => {
    if (error instanceof DailyReset) return { reason: "game ended" as const };
    if (error instanceof ReservationExpired) return { reason: "slow down" as const };
    throw error;
  });
  if ("reason" in reserved) return { status: "refused", ...reserved };

  const { callId } = reserved;
  // The commit itself can stall. Nothing has left the server yet, so a zero bill is certain.
  if (Date.now() >= sendBy || (resetAt !== undefined && Date.now() >= resetAt)) {
    await settle(callId, { inputTokens: 0, outputTokens: 0 });
    return { status: "refused", reason: resetAt !== undefined && Date.now() >= resetAt ? "game ended" : "slow down" };
  }
  let reply: Reply | undefined;
  try {
    reply = await inTime(provider.send({ model, input, maxOutputTokens }, callId));
    if (!isKnownUsage(reply.usage)) return { status: "unconfirmed", callId, reply };
    const charged = await recordCharge(callId, reply.usage);
    if (charged === undefined) return { status: "unconfirmed", callId, reply };
    if (reply.usage.inputTokens > bound.maxInputTokens || reply.usage.outputTokens > maxOutputTokens) {
      return { status: "settled", reply, charged, exceededBound: true };
    }
    return { status: "settled", reply, charged };
  } catch {
    // Provider exceptions can attach the entire request and response, even inside a nested cause.
    const error = new Error(reply ? "Could not record the bill" : "Could not confirm the provider's reply");
    return { status: "unconfirmed", callId, reply, error };
  }
}

export function mostItCosts(
  prices: Record<string, Price>, { model, input, maxOutputTokens }: PaidRequest,
): { price: Price; most: number; maxInputTokens: number } | { reason: RefusalReason } {
  // A token covers at least one byte, so the byte count bounds the input tokens.
  const inputBytes = Buffer.byteLength(input);
  if (inputBytes > MAX_INPUT_BYTES || !(maxOutputTokens > 0 && maxOutputTokens <= MAX_OUTPUT_TOKENS)) {
    return { reason: "too large" };
  }
  const price = prices[model];
  if (!(price?.input > 0 && price.output > 0)) return { reason: "unknown price" };
  const maxInputTokens = inputBytes + FRAMING_TOKENS;
  return { price, maxInputTokens, most: cost(price, { inputTokens: maxInputTokens, outputTokens: maxOutputTokens }) };
}

/** Stops waiting for a call that takes too long. The provider may still charge for it. */
async function inTime<T>(sending: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(reject, TIME_LIMIT_MS, new Error("The provider took too long"));
  });
  try {
    return await Promise.race([sending, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Records the bill of a call that has ended. Returns false if no reservation is waiting under this ID. */
export async function settle(callId: string, usage: Usage): Promise<boolean> {
  return (await recordCharge(callId, usage)) !== undefined;
}

/** Report exactly what the ledger recorded, even when several calls settle at once. */
async function recordCharge(callId: string, usage: Usage) {
  if (!isKnownUsage(usage)) throw new RangeError("Usage must be whole numbers of tokens");
  return transaction(async (db) => {
    const { rows: [price] } = await db.query<Price>(
      `select input_price as input, output_price as output from paid_calls
        where id = $1 and charged is null for update`,
      [callId],
    );
    if (!price) return;
    const charged = cost(price, usage);
    await db.query("update paid_calls set charged = $2 where id = $1", [callId, charged]);
    return charged;
  });
}

/** The ledger lock covers every limit and the write. Failed readings still count. */
async function countCall(db: Connection, network: string, start: Date, most: number) {
  // An unknown bill stops occupying a slot after the timeout but keeps its full reservation.
  const ago = (ms: number) => new Date(start.getTime() - ms);
  const { rows: [play] } = await db.query<{ running: number; starts: number; spent: number }>(
    `select count(*) filter (where charged is null and reserved_at > $1)::int as running,
            count(*) filter (where reserved_at > $2)::int as starts,
            coalesce(sum(coalesce(charged, reserved)), 0)::float8 as spent
       from paid_calls where allowance = 'play' and reserved_at > $3`,
    [ago(CALL_ENDS_WITHIN_MS), ago(MINUTE_MS), ago(24 * 60 * MINUTE_MS)],
  );
  if (play.running >= MAX_RUNNING || play.starts >= MAX_STARTS_PER_MINUTE) return "slow down";
  if (play.spent + most > PLAY_PER_24_HOURS) return "play paused";

  const today = pacificDay(start);
  // Only the daily count resets at midnight. The minute can straddle two rows.
  const { rows: [previous] } = await db.query<{ calls: number; recent: number }>(
    `select coalesce(max(calls) filter (where day = $1), 0) as calls,
            count(*) filter (where started > $3)::int as recent
       from daily_calls left join lateral unnest(recent_starts) as starts(started) on true
      where network = $2`,
    [today, network, ago(MINUTE_MS)],
  );
  if (previous.calls >= DAILY_CALLS_PER_NETWORK) return "too many calls";
  if (previous.recent >= CALLS_PER_NETWORK_PER_MINUTE) return "slow down";

  await db.query("delete from daily_calls where day < $1 and (recent_starts[1] is null or recent_starts[1] <= $2)", [today, ago(MINUTE_MS)]);
  await db.query(
    `insert into daily_calls as prior (day, network, calls, recent_starts) values ($1, $2, 1, array[$3::timestamptz])
     on conflict (day, network) do update set calls = prior.calls + 1,
       recent_starts = array_prepend($3, prior.recent_starts[1:$4])`,
    [today, network, start, CALLS_PER_NETWORK_PER_MINUTE - 1],
  );
}

/** What an allowance has left. With a cutoff, unsettled calls that were reserved after it count as free. */
async function remaining(db: Connection, allowance: Allowance, cutoff: Date | "infinity" = "infinity") {
  const { rows: [spent] } = await db.query<{ own: number; total: number }>(
    `select coalesce(sum(coalesce(charged, reserved)) filter (where allowance = $1), 0)::float8 as own,
            coalesce(sum(coalesce(charged, reserved)), 0)::float8 as total
       from paid_calls where charged is not null or reserved_at <= $2`,
    [allowance, cutoff],
  );
  return Math.min(ALLOWANCES[allowance] - spent.own, TOTAL - spent.total);
}

/** Amounts are millionths of a dollar. `held` is the most that the unconfirmed calls can cost. */
export type Cost = { calls: number; charged: number; unconfirmed: number; held: number };

/** What play has cost on each Pacific day. A play call can't be reserved once its day is over. */
export async function playCosts(db: Connection) {
  const { rows } = await db.query<Cost & { day: string }>(
    `select (reserved_at at time zone 'America/Los_Angeles')::date::text as day, count(*)::int as calls,
            coalesce(sum(charged), 0)::float8 as charged, (count(*) - count(charged))::int as unconfirmed,
            coalesce(sum(reserved) filter (where charged is null), 0)::float8 as held
       from paid_calls where allowance = 'play' group by 1 order by 1`,
  );
  return rows;
}

/** Rounds up, so the ledger never records less than the provider charges. */
function cost(price: Price, { inputTokens, outputTokens }: Usage) {
  return Math.ceil(inputTokens * price.input + outputTokens * price.output);
}

export function isKnownUsage(usage: Usage | undefined): usage is Usage {
  return [usage?.inputTokens, usage?.outputTokens].every((tokens) => Number.isSafeInteger(tokens) && tokens! >= 0);
}
