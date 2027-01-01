import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as demo } from "../app/api/demo/route.ts";
import { POST as measurements } from "../app/api/measurements/route.ts";
import { POST } from "../app/api/tries/route.ts";

export const origin = "http://localhost";

/** A request from a guest's browser. */
function fromBrowser(path: string, guest: string, body: object, headers: Record<string, string>) {
  return new NextRequest(`${origin}${path}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: `airtight-guest=${guest}`, ...headers },
    body: JSON.stringify(body),
  });
}

/** The address is the one Vercel would report. `lastPlayed` is the date this browser remembers. */
type Browser = { address?: string; lastPlayed?: string };

export function play(gameId: string, guest: string, action: object, { address = "203.0.113.1", lastPlayed }: Browser = {}) {
  const cookie = `airtight-guest=${guest}` + (lastPlayed ? `; airtight-last-played=${lastPlayed}` : "");
  return POST(fromBrowser("/api/tries", guest, { gameId, ...action }, { "x-vercel-forwarded-for": address, cookie }));
}

/** Tells the server something only the page can see. */
export function measure(guest: string, measurement: object, headers = {}) {
  return measurements(fromBrowser("/api/measurements", guest, measurement, headers));
}

export function submit(gameId: string, rule: string, guest: string = randomUUID(), browser?: Browser) {
  return play(gameId, guest, { submissionId: randomUUID(), rule }, browser);
}

/** Picks an example in the demo. */
export function pick(gameId: string, choice: { exampleId: string } | { perfect: true }) {
  return demo(new Request(`${origin}/api/demo`, { method: "POST", body: JSON.stringify({ gameId, ...choice }) }));
}
