import { createHmac } from "node:crypto";
import { z } from "zod";

export const guestCookie = "airtight-guest";
const guestId = z.uuidv4().toLowerCase();

export function readGuest(cookies: { get(name: string): { value: string } | undefined }) {
  return guestId.safeParse(cookies.get(guestCookie)?.value).data;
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
