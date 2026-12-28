import type { AddressInfo } from "node:net";
import { onTestFinished } from "vitest";
import { createReviewServer } from "../src/reports/server.ts";

/** Opens the reviewer's local page for the length of one test. */
export async function openReview() {
  const server = createReviewServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections(); // Chrome can open one it never uses, and `close` would wait for it.
  }));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const send = (path: string, method = "GET", body?: string) => fetch(origin + path, { method, body });
  return {
    origin,
    send,
    /** Every report as the page receives it. */
    reports: async () => (await send("/reports")).json(),
    answer: (id: string, reference: string | null) => send(`/reports/${id}`, "PUT", JSON.stringify({ reference })),
  };
}
