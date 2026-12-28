import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

export const guestCookie = "airtight-guest";
/** Holds the date of this browser's last score. That's all it takes to count a returning player once cleanup has deleted every guest ID. */
export const lastPlayedCookie = "airtight-last-played";
const guestId = z.uuidv4().toLowerCase();

type Cookies = { get(name: string): { value: string } | undefined };

export function readGuest(cookies: Cookies) {
  return guestId.safeParse(cookies.get(guestCookie)?.value).data;
}

export function readLastPlayed(cookies: Cookies) {
  return z.iso.date().safeParse(cookies.get(lastPlayedCookie)?.value).data;
}

/** Keeps a cookie from the page's own scripts, and from requests that other sites start unless someone follows a link here. */
export function cookieSettings(request: NextRequest, maxAge: number) {
  return { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", maxAge } as const;
}

/**
 * Stands for a visitor's network without keeping their address. Vercel sets this
 * header itself, so nobody can choose it. Without one, everybody shares a limit.
 */
export function readNetwork(headers: Headers) {
  const address = headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  // A plain hash could be undone by trying every address. The database doesn't hold this key.
  return createHmac("sha256", process.env.DATABASE_URL ?? "").update(address).digest("hex");
}
