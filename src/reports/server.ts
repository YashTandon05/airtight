import { createServer, type IncomingMessage, type Server } from "node:http";
import { text } from "node:stream/consumers";
import { z } from "zod";
import { verdictSchema } from "../game/score.ts";
import { localPage } from "../readings/local-page.ts";
import { deleteReport, reviewedReports, reviewReport, waitingReports } from "./reports.ts";

const answerSchema = z.object({ reference: verdictSchema });

/** Serves the review page on this computer. */
export function createReviewServer(): Server {
  return createServer(async (request, response) => {
    try {
      const { status, type = "application/json", body } = await answer(request);
      response.writeHead(status, { "content-type": type }).end(body);
    } catch (error) {
      console.error(error);
      response.writeHead(500).end();
    }
  });
}

async function answer(request: IncomingMessage): Promise<{ status: number; type?: string; body?: string }> {
  // Another website can point its own name at this computer. Answer only to the name of this one.
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(request.headers.host ?? "")) return { status: 403 };

  const route = `${request.method} ${request.url}`;
  if (route === "GET /") {
    return { status: 200, type: "text/html; charset=utf-8", body: localPage(new URL("review.html", import.meta.url)) };
  }
  if (route === "GET /reports") {
    return { status: 200, body: JSON.stringify({ waiting: await waitingReports(), reviewed: await reviewedReports() }) };
  }
  const [, method, id] = route.match(/^(PUT|DELETE) \/reports\/(.+)$/) ?? [];
  if (method === "DELETE") return { status: await deleteReport(id) ? 204 : 404 };
  if (method === "PUT") {
    const review = answerSchema.safeParse(parseJson(await text(request)));
    if (!review.success) return { status: 400 };
    return { status: await reviewReport(id, review.data.reference) ? 204 : 404 };
  }
  return { status: 404 };
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}
