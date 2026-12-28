import type { NextRequest } from "next/server";
import { measurementRequest, recordMeasurement } from "../../../src/server/measurements.ts";
import { readRequest } from "../read-request.ts";

export async function POST(request: NextRequest) {
  const read = await readRequest(request, measurementRequest);
  if ("refusal" in read) return read.refusal;
  return new Response(null, { status: await recordMeasurement(read.guest, read.input) ? 204 : 404 });
}
