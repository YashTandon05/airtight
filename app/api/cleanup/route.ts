import { clearExpiredGames } from "../../../src/server/cleanup.ts";
import { transaction } from "../../../src/server/postgres.ts";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  await transaction(clearExpiredGames);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
