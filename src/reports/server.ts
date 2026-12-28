import type { IncomingMessage, Server } from "node:http";
import { text } from "node:stream/consumers";
import { z } from "zod";
import { verdictSchema } from "../game/score.ts";
import { localPage, localServer, parseJson } from "../readings/local-page.ts";
import { deleteReport, reviewedReports, reviewReport, waitingReports } from "./reports.ts";

const reviewSchema = z.object({ reference: verdictSchema.nullable() });

/** Serves the review page on this computer. */
export function createReviewServer(): Server {
  return localServer(respond);
}

async function respond(request: IncomingMessage) {
  const route = `${request.method} ${request.url}`;
  if (route === "GET /") return localPage(new URL("review.html", import.meta.url));
  if (route === "GET /reports") {
    return { status: 200, body: JSON.stringify({ waiting: await waitingReports(), reviewed: await reviewedReports() }) };
  }
  const [, method, id] = route.match(/^(PUT|DELETE) \/reports\/(.+)$/) ?? [];
  if (method === "DELETE") return { status: await deleteReport(id) ? 204 : 404 };
  if (method === "PUT") {
    const review = reviewSchema.safeParse(parseJson(await text(request)));
    if (!review.success) return { status: 400 };
    return { status: await reviewReport(id, review.data.reference) ? 204 : 404 };
  }
  return { status: 404 };
}
