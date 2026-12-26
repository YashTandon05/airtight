import type { PlayRequest } from "../src/server/game.ts";

export async function sendPlayRequest(action: PlayRequest) {
  const response = await fetch("/api/tries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  const data = await response.json();
  if ("lateScore" in data && (!("submissionId" in action) || response.headers.get("X-Submission-Id") !== action.submissionId)) {
    throw new Error("This score belongs to another submission");
  }
  if (!response.ok && typeof data.error !== "string") throw new Error("Missing error message");
  return { response, data };
}
