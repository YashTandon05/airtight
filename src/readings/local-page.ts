import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

type Reply = { status: number; type?: string; body?: string };
type Respond = (request: IncomingMessage) => Promise<Reply>;

/** Serves a page for people who read rules on this computer. If a request fails, the page keeps running. */
export function localServer(respond: Respond): Server {
  return createServer((request, response) => void handle(request, response, respond));
}

async function handle(request: IncomingMessage, response: ServerResponse, respond: Respond) {
  try {
    // Another website can point its own name at this computer. Answer only to the name of this one.
    const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(request.headers.host ?? "");
    const { status, type = "application/json", body } = local ? await respond(request) : { status: 403 };
    // Otherwise the browser would keep private rules on disk after the page closes.
    response.writeHead(status, { "content-type": type, "cache-control": "no-store" }).end(body);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}

/** One of those pages. They share their styles and their guide. */
export function localPage(page: URL): Reply {
  const body = readFileSync(page, "utf8")
    .replace(/<!-- include (\S+) -->/g, (_, file) => readFileSync(new URL(file, import.meta.url), "utf8").trimEnd());
  return { status: 200, type: "text/html; charset=utf-8", body };
}

/** What one of those pages sent, or undefined if it isn't JSON. */
export function parseJson(body: string): unknown {
  try {
    // oxlint-disable-next-line no-restricted-properties -- A request, not a file.
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}
