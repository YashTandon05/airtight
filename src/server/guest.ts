import { z } from "zod";

export const guestCookie = "airtight-guest";
const guestId = z.uuidv4().toLowerCase();

export function readGuest(cookies: { get(name: string): { value: string } | undefined }) {
  return guestId.safeParse(cookies.get(guestCookie)?.value).data;
}
