import type { Refusal } from "./daily.ts";
import { transaction } from "./postgres.ts";

// What the server notices while someone plays. A note that can't be saved is lost, because the reply matters more.
// Take every note before checking for midnight. Nothing may hold up a reply that has passed that check.
const note = (sql: string, values: unknown[]) => transaction((db) => db.query(sql, values)).then(() => {}, () => {});

/** Why a submission came back without a score. */
export const noteRefusal = (submissionId: string, reason: NonNullable<Refusal["reason"]>) => note(
  "update submissions set refusals = array_append(refusals, $2) where id = $1 and $2 <> all(refusals)", [submissionId, reason],
);

/** The judge was sent a reading that left no judgment. It may still have been paid for, so the ledger's calls have to add up. */
export const noteUnusedReading = (gameId: string) => note(
  "update daily_games set unused_readings = unused_readings + 1 where id = $1", [gameId],
);

/** The player asked again for a score they already had, because its reply never reached them. */
export const noteRetry = (submissionId: string) => note(
  "update scored_tries set feedback_kind = 'retried' where submission_id = $1", [submissionId],
);

/** A guest opened a friend's link. It can only have led to their game if they hadn't submitted anything before. */
export const noteArrival = (gameId: string, guest: string) => note(
  `insert into arrivals (game_id, guest_id) select $1::uuid, $2::uuid
    where not exists (select 1 from submissions where game_id = $1 and guest_id = $2)
      and not exists (select 1 from arrivals where game_id = $1 and guest_id = $2)`,
  [gameId, guest],
);
