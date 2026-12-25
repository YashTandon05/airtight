import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { guestCookie, readGuest } from "./src/server/guest.ts";

// Establish the browser's identity before any tab can spend its first try.
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  response.cookies.set(guestCookie, readGuest(request.cookies) ?? randomUUID(), {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    maxAge: 25 * 60 * 60, // Cover even the longest Pacific day.
  });
  return response;
}

export const config = { matcher: "/" };
