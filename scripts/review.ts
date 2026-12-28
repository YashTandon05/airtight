// Opens the page where reports are reviewed: `npm run review`. With `.env.live` it uses the live database, and
// otherwise the one `npm run dev` uses.
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { waitingReports } from "../src/reports/reports.ts";
import { createReviewServer } from "../src/reports/server.ts";

process.on("SIGINT", () => process.exit()); // Leave the local database free for the game.
try {
  const { length } = await waitingReports();
  const server = createReviewServer().listen(Number(process.env.PORT ?? 4401), "127.0.0.1");
  await once(server, "listening");
  console.log(`Reports to review: ${length}\nhttp://127.0.0.1:${(server.address() as AddressInfo).port}\nPress Ctrl+C to stop. Every answer is already saved.`);
} catch (error) {
  const { message, code } = error as NodeJS.ErrnoException;
  console.error(message || code);
  process.exit(1);
}
