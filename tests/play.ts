import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { POST } from "../app/api/tries/route.ts";

export const origin = "http://localhost";

/** Sends one action from a guest's browser. The address is the one Vercel would report. */
export function play(gameId: string, guest: string, action: object, address = "203.0.113.1") {
  return POST(new NextRequest(`${origin}/api/tries`, {
    method: "POST",
    headers: {
      origin, "content-type": "application/json", cookie: `airtight-guest=${guest}`, "x-forwarded-for": address,
    },
    body: JSON.stringify({ gameId, ...action }),
  }));
}

export function submit(gameId: string, rule: string, guest: string = randomUUID(), address?: string) {
  return play(gameId, guest, { submissionId: randomUUID(), rule }, address);
}
