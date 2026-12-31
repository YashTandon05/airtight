/** Takes millionths of a dollar. */
export const dollars = (amount: number) => "$" + (amount / 1_000_000).toFixed(7).replace(/0$/, "");

/** The median of 30 times is the 15th fastest, and their 95th percentile is the 29th. */
export function percentiles(ms: number[]) {
  const times = ms.toSorted((a, b) => a - b);
  const percentile = (p: number) => Math.round(times[Math.ceil(times.length * p) - 1]);
  return `p50 ${percentile(0.5)} ms, p95 ${percentile(0.95)} ms`;
}

export const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;
