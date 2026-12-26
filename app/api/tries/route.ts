import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { submitRule } from "../../../src/server/game.ts";

const submission = z.strictObject({ gameId: z.uuidv4(), rule: z.string() });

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
  const input = submission.safeParse(body);
  if (!input.success) return refuse(400, "Submit a rule for today's puzzle.");
  const { gameId, rule } = input.data;
  const result = await submitRule(gameId, rule, request.cookies.get("guest")?.value);
  if (result.error !== undefined) return refuse(result.status, result.error);
  const response = NextResponse.json(result.progress, { headers: { "Cache-Control": "private, no-store" } });
  response.cookies.set("guest", result.guest, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    maxAge: 25 * 60 * 60,
  });
  return response;
}
