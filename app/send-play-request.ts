import type { PlayRequest } from "../src/server/game.ts";

export async function sendPlayRequest(action: PlayRequest) {
  const response = await fetch("/api/tries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  // The host can throttle a request before the route gets to write its JSON error.
  const data = await response.json().catch(() => undefined);
  if (response.status === 429 && typeof data?.error !== "string") {
    return { response, data: { error: "Too many requests. Try again in a minute." }, newlyScored: false };
  }
  if (!data) throw new Error("Missing reply");
  const expected = "submissionId" in action ? action.submissionId : null;
  if (response.ok && (response.headers.get("X-Submission-Id") !== expected || ("lateScore" in data && !expected))) {
    throw new Error("This score belongs to another submission");
  }
  if (!response.ok && typeof data.error !== "string") throw new Error("Missing error message");
  return { response, data, newlyScored: response.headers.has("X-New-Try") };
}
