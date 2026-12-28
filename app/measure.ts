import type { ShareChoice } from "../src/game/share.ts";
import type { MeasurementRequest } from "../src/server/measurements.ts";

// Tells the server what only the page can see. The player never waits for this or hears that it failed.

function send(measurement: MeasurementRequest) {
  return fetch("/api/measurements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(measurement),
    keepalive: true, // Arrives even if the player leaves the page.
  });
}

/** Says that the player copied their link with this choice. It can't say whether they sent it to anyone. */
export function linkCopied(gameId: string, copied: ShareChoice) {
  send({ gameId, copied }).catch(() => {});
}

/** Says that the budget was spent before this player had finished. */
export function turnedAway(gameId: string) {
  send({ gameId, turnedAway: true }).catch(() => {});
}

/** A submission whose score isn't on the page yet, and how many scores the page showed when it was sent. */
type Clock = { submissionId: string; started: number; scores: number };
// This tab's storage keeps the clock running through a reload.
const key = "airtight-clock";
const running = () => JSON.parse(sessionStorage.getItem(key) ?? "null") as Clock | null;

/** Starts timing a submission. A retry keeps the clock it has. */
export function startClock(submissionId: string, scores: number) {
  try {
    if (running()?.submissionId === submissionId) return;
    sessionStorage.setItem(key, JSON.stringify({ submissionId, scores, started: Date.now() } satisfies Clock));
  } catch {
    // A browser can refuse to store anything. Then nobody times this score.
  }
}

/** Reports how long the score took, once the page shows more of them than when the clock started. */
export async function stopClock(scores: number) {
  try {
    const clock = running();
    if (!clock || scores <= clock.scores) return;
    const { submissionId, started } = clock;
    const { status } = await send({ submissionId, feedbackMs: Date.now() - started }).catch(() => ({ status: 0 }));
    // 404 means the new score came from another tab, so this submission is still waiting for its own.
    if (status !== 404 && running()?.submissionId === submissionId) sessionStorage.removeItem(key);
  } catch {
    // The storage is blocked, so no clock was started either.
  }
}
