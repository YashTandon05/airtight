import { createHmac } from "node:crypto";
import { isIPv4, isIPv6, SocketAddress } from "node:net";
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
 * Only Vercel sets this header for us. On other hosts a visitor could choose
 * any address, so everyone shares a limit. VERCEL_REGION is set at runtime.
 */
export function readNetwork(headers: Headers) {
  const address = process.env.VERCEL_REGION ? headers.get("x-vercel-forwarded-for") ?? "" : "";
  // A plain hash could be undone by trying every address. The database doesn't hold this key.
  return createHmac("sha256", process.env.DATABASE_URL ?? "").update(networkOf(address)).digest("hex");
}

function networkOf(address: string) {
  if (isIPv4(address)) return address;
  if (!isIPv6(address) || address.includes("%")) return "";

  // Node renders mapped IPv4 addresses as ::ffff:a.b.c.d even for hexadecimal input.
  const canonical = new SocketAddress({ address, family: "ipv6" }).address;
  const mapped = canonical.slice("::ffff:".length);
  if (canonical.startsWith("::ffff:") && isIPv4(mapped)) return mapped;

  // Devices can rotate their last 64 bits. Expand :: before taking the first four groups.
  const [left, right] = canonical.split("::");
  const head = left ? left.split(":") : [];
  const tail = right ? right.split(":") : [];
  const zeros = Array<string>(8 - head.length - tail.length).fill("0");
  return [...head, ...zeros, ...tail].slice(0, 4).join(":");
}
