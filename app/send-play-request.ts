import type { PlayRequest } from "../src/server/game.ts";

export async function sendPlayRequest(action: PlayRequest) {
  const response = await fetch("/api/tries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  const data = await response.json();
  if (!response.ok && typeof data.error !== "string") throw new Error("Missing error message");
  return { response, data };
}
