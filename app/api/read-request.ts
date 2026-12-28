import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { readGuest } from "../../src/server/guest.ts";

export function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/** Reads one small JSON request that a guest's own page sent. Anything else gets the refusal to reply with. */
export async function readRequest<Input>(
  request: NextRequest, schema: ZodType<Input>,
): Promise<{ guest: string; input: Input } | { refusal: NextResponse }> {
  const refusal = (status: number, error: string) => ({ refusal: refuse(status, error) });
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (request.headers.get("origin") !== `${request.nextUrl.protocol}//${host}`) {
    return refusal(403, "Submit from the puzzle page.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return refusal(415, "Send a JSON submission.");
  }

  // Bound the bytes actually read, including requests without Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return refusal(400, "Missing submission.");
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
        return refusal(413, "Submission too large.");
      }
      chunks.push(value);
    }
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return refusal(400, "Invalid submission.");
  }
  const input = schema.safeParse(body);
  if (!input.success) return refusal(400, "Invalid request for today's puzzle.");
  const guest = readGuest(request.cookies);
  if (!guest) return refusal(400, "Allow cookies and refresh the puzzle before submitting.");
  return { guest, input: input.data };
}
