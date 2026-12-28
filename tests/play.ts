import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as demo } from "../app/api/demo/route.ts";
import { POST as measurements } from "../app/api/measurements/route.ts";
import { POST } from "../app/api/tries/route.ts";

export const origin = "http://localhost";

/** A request from a guest's browser. The address is the one Vercel would report. */
function fromBrowser(path: string, guest: string, body: object, address = "203.0.113.1", lastPlayed?: string) {
  const cookie = `airtight-guest=${guest}` + (lastPlayed ? `; airtight-last-played=${lastPlayed}` : "");
  return new NextRequest(`${origin}${path}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie, "x-forwarded-for": address },
    body: JSON.stringify(body),
  });
}

export function play(gameId: string, guest: string, action: object, address?: string, lastPlayed?: string) {
  return POST(fromBrowser("/api/tries", guest, { gameId, ...action }, address, lastPlayed));
}

/** Reports something only the page can see. */
export function measure(guest: string, measurement: object) {
  return measurements(fromBrowser("/api/measurements", guest, measurement));
}

export function submit(gameId: string, rule: string, guest: string = randomUUID(), address?: string) {
  return play(gameId, guest, { submissionId: randomUUID(), rule }, address);
}

/** Picks an example in the demo. */
export function pick(gameId: string, choice: { exampleId: string } | { perfect: true }) {
  return demo(new Request(`${origin}/api/demo`, { method: "POST", body: JSON.stringify({ gameId, ...choice }) }));
}
