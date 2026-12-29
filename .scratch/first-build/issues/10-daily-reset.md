# 10: Cross Pacific midnight safely

**What to build:** Expire yesterday’s links and wording, show a late score once and reset all three tries.

**Blocked by:** 06 Compare results with a friend · 07 Report a disputed verdict · 09 Handle limits and failed judgments

**Status:** done

## Acceptance criteria

- [x] Accept at 11:59:59 p.m. Pacific and finish at 12:00:02 a.m. Only the submitting guest sees the old score once. Replaying the response, refreshing or reopening yesterday reveals nothing. No old share link can be minted.
- [x] Expire the entire previous link at reset even before cleanup runs. A repeated puzzle has new progress, judgments and links. A stale submission cannot charge today. Check both Pacific daylight saving transitions.
- [x] Keep unsettled reservations intact. Remove temporary rule text, quotations and explanations from active storage. A guest who shares one try and reports another retains only the explicitly reported context for review.
- [x] Verify with distinguishable example text that logs, traces, errors and analytics retain no reconstructable player wording. Preserve allowed counts, costs, outcomes and timings.

**Decisions** · Q23–25, Q38 · ADRs 4–5

## Comments

- **From ticket 09.** A reading that ends after midnight already scores the game that accepted it and comes back once, and a later request for that game gets a 409. The response is ordinary progress, so a late third try includes all ten cases. Decide whether that counts as an expired result.
- `daily_calls` rows go only with a paid call on a later day, so they stay for good once the money runs out. Expired `pending_readings` rows go with the next submission. Cleanup should delete both. A `daily_calls` row holds a keyed hash of an address, and a claim holds a plain hash of the wording.
- A submission that never scored now keeps its row in `submissions`. The row holds only IDs.
- **From ticket 06.** [Shared results](../../../src/server/schema.sql) store a random link ID, daily game, guest and optional try number. Delete expired rows with other temporary data. Deleting a daily game also removes its links. [Sharing tests](../../../app/api/tries/sharing.test.ts) cover expiry before cleanup and both daylight saving transitions. The page uses the server’s `resetInMs` to remove open comparisons and sharing controls. A late score still needs the separate handling described above.
- **From ticket 07.** Keep `reports`, `puzzles`, `ledger` and `paid_calls` whole. A report is its own copy, so never delete one by date or give it a foreign key. Only a reviewer deletes them. `paid_calls` is how the $20 cap remembers what was spent, and no paid call starts without the row in `ledger`.
- Delete a past day's `scored_tries`, `judgments`, `submissions`, `surrenders`, `shared_results`, `pending_readings`, `daily_calls` and `daily_games`. The `reported` marks in `scored_tries` are the only thing that shows who sent a report. These rows are also the only record of how many tries, finishes and links a day had, and ticket 14 needs those numbers. Save the counts first, without any wording.
- A page left open can still report yesterday's verdict, and the server copies it from the saved try. Wait about an hour after midnight before deleting tries. Until then a past day's wording is still stored, so check that nothing but a report reads it.
- The [reporting test](../../../app/api/tries/reporting.test.ts) for a report that outlives its game empties the tables with SQL. Have it run the real cleanup instead.
- `transaction()` drops the row that Postgres quotes in an error, so a failed save can't log a rule. The judge's own errors still can.

Implemented and reviewed on 2026-12-26.

- The [submission tests](../../../app/api/tries/judging.test.ts) score a third try at 12:00:02 a.m. Pacific. Two deliveries get one score. Only that number comes back, with no access to earlier results, links or unseen verdicts. A refresh starts with three tries. [Chrome](../../../tests/browser-play.test.ts) checks replies delayed in transit, a suspended tab and replays in another browser.
- [Sharing tests](../../../app/api/tries/sharing.test.ts) cover both clock changes and a returning puzzle. The review found that a write started before midnight could finish after it. The [Postgres checks](../../../app/api/tries/reporting.test.ts) now block links, surrenders and scores at the write. Blocking the ledger, daily limit or reservation also leaves the new day untouched.
- [Cleanup](../../../src/server/cleanup.ts) waits an hour for reports from open pages. A visit or the [scheduled request](../../../app/api/cleanup/route.test.ts) then saves totals and removes expired games. The [storage checks](../../../src/server/cleanup.test.ts) keep a reported verdict, remove the other wording and settle an old bill. Two cleanups cannot count the same day.
- [Production checks](../../../tests/build.test.ts) inspect application logs and OpenTelemetry traces. [Spending](../../../src/server/spending.test.ts) and [database](../../../src/server/postgres.test.ts) tests check errors that quoted inputs. [Portfolio evidence](../../../docs/portfolio.md#crossing-pacific-midnight) covers local tests. Ticket 15 covers the hosted schedule and external logs.
- Local verification passed with two Vitest workers. `npm run check` ran 229 embedded tests and 35 production checks. `npm run test:postgres` passed all 239 tests. `npm run test:locks` caught all 13 changes. The random-games fix merged alongside ticket 10 in `e73b6d9`. The [combined checks for tickets 08–10](../../../docs/portfolio.md#try-it-without-credentials) passed on that commit.

Follow-up after the merge on 2026-12-26.

- A [PostgreSQL test](../../../app/api/tries/judging.test.ts) delays the release of a claim across midnight. The score and release now commit together. A report about a previously shown miss still succeeds while the finish waits. A report about an unseen verdict gets 409 before, during and after the wait. Only the first report reaches the reviewer.
- The [cleanup tests](../../../src/server/cleanup.test.ts) now start with empty reports and daily totals. All 240 PostgreSQL tests passed locally in the usual order and with shuffle seed 3. The [lock checks](../../../scripts/test-locks.ts) caught all 14 changes, including moving the claim release back outside the transaction.
