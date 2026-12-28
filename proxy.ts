import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookieSettings, guestCookie, readGuest } from "./src/server/guest.ts";

// Establish the browser's identity before any tab can spend its first try.
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const longestDay = 25 * 60 * 60; // The Pacific day when the clocks go back.
  response.cookies.set(guestCookie, readGuest(request.cookies) ?? randomUUID(), cookieSettings(request, longestDay));
  return response;
}

export const config = { matcher: "/" };
