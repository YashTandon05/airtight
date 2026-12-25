# 10: Cross Pacific midnight safely

**What to build:** Expire yesterday’s links and wording, show a late score once and reset all three tries.

**Blocked by:** 06 Compare results with a friend · 07 Report a disputed verdict · 09 Handle limits and failed judgments

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Accept at 11:59:59 p.m. Pacific and finish at 12:00:02 a.m. Only the submitting guest sees the old score once. Replaying the response, refreshing or reopening yesterday reveals nothing. No old share link can be minted.
- [ ] Expire the entire previous link at reset even before cleanup runs. A repeated puzzle has new progress, judgments and links. A stale submission cannot charge today. Check both Pacific daylight saving transitions.
- [ ] Keep unsettled reservations intact. Remove temporary rule text, quotations and explanations from active storage. A guest who shares one try and reports another retains only the explicitly reported context for review.
- [ ] Verify with distinguishable example text that logs, traces, errors and analytics retain no reconstructable player wording. Preserve allowed counts, costs, outcomes and timings.

**Decisions** · Q23–25, Q38 · ADRs 4–5

## Comments

- **From ticket 09.** A reading that ends after midnight already scores the game that accepted it and comes back once, and a later request for that game gets a 409. The response is ordinary progress, so a late third try includes all ten cases. Decide whether that counts as an expired result.
- `daily_calls` rows go with the next day's first paid call, and expired `pending_readings` rows go with the next submission. On a quiet day both stay until then, so cleanup should delete them too. A claim holds a plain hash of the wording.
