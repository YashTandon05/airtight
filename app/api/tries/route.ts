import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { playGame } from "../../../src/server/game.ts";
import { readGuest } from "../../../src/server/guest.ts";

const playRequest = z.union([
  z.strictObject({ gameId: z.uuidv4(), rule: z.string() }),
  z.strictObject({ gameId: z.uuidv4(), confirmGiveUp: z.literal(true) }),
  z.strictObject({ gameId: z.uuidv4(), revealExample: z.literal(true) }),
]);

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (request.headers.get("origin") !== `${request.nextUrl.protocol}//${host}`) {
    return refuse(403, "Submit from the puzzle page.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return refuse(415, "Send a JSON submission.");
  }

  // Bound the bytes actually read, including requests without Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return refuse(400, "Missing submission.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  let body: unknown;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) {
        await reader.cancel();
        return refuse(413, "Submission too large.");
      }
      chunks.push(value);
    }
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return refuse(400, "Invalid submission.");
  }
  const input = playRequest.safeParse(body);
  if (!input.success) return refuse(400, "Invalid request for today's puzzle.");
  const guest = readGuest(request.cookies);
  if (!guest) return refuse(400, "Allow cookies and refresh the puzzle before submitting.");
  const result = await playGame(guest, input.data);
  if (result.error !== undefined) return refuse(result.status, result.error);
  return NextResponse.json(result.data, { headers: { "Cache-Control": "private, no-store" } });
}
