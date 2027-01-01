import { NextResponse, type NextRequest } from "next/server";
import { playGame, playRequest } from "../../../src/server/game.ts";
import { cookieSettings, lastPlayedCookie, readLastPlayed, readNetwork } from "../../../src/server/guest.ts";
import { readRequest, refuse } from "../read-request.ts";

const REMEMBER_PLAY_SECONDS = 30 * 24 * 60 * 60;

export async function POST(request: NextRequest) {
  const read = await readRequest(request, playRequest);
  if ("refusal" in read) return read.refusal;
  const { guest, input } = read;
  const visitor = { guest, network: readNetwork(request.headers), lastPlayed: readLastPlayed(request.cookies) };
  const result = await playGame(visitor, input);
  if ("error" in result) {
    const response = refuse(result.status, result.error);
    if (result.retryAfter) response.headers.set("Retry-After", String(result.retryAfter));
    return response;
  }
  const response = NextResponse.json(result.data, { headers: { "Cache-Control": "private, no-store" } });
  if ("submissionId" in input) {
    response.headers.set("X-Submission-Id", input.submissionId);
    // A newly scored try can still arrive late in transit. A replay has no new score.
    if ("scored" in result) response.headers.set("X-New-Try", "1");
    response.cookies.set(lastPlayedCookie, result.day, cookieSettings(request, REMEMBER_PLAY_SECONDS));
  }
  return response;
}
