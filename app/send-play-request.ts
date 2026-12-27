import type { PlayRequest } from "../src/server/game.ts";

export async function sendPlayRequest(action: PlayRequest) {
  const response = await fetch("/api/tries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  const data = await response.json();
  const expected = "submissionId" in action ? action.submissionId : null;
  if (response.ok && (response.headers.get("X-Submission-Id") !== expected || ("lateScore" in data && !expected))) {
    throw new Error("This score belongs to another submission");
  }
  if (!response.ok && typeof data.error !== "string") throw new Error("Missing error message");
  return { response, data, newlyScored: response.headers.has("X-New-Try") };
}
