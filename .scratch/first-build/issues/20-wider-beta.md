# 20: Show evidence for the wider beta

**What to build:** Require 388/400, a visible beta label and verified public examples that protect player privacy.

**Blocked by:** 17 Give Airtight its illustrated identity · 19 Run the independent evaluation

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Check all five reviewed puzzles with their own illustrations and demos. Display a visible beta label and report both the held-out verdict count and the whole-judgment count.
- [ ] Reproduce verified failures with original, publishable examples. Explain the expected reading, what the judge did and what changed or remains open. Exclude player wording, private cases, links and identifiers.
- [ ] If the final run has no errors, say so accurately. Label verified errors from earlier versions separately. Never invent a failure.
- [ ] Stay unlisted if the accuracy threshold, visible label or public error evidence is missing. Verify that 388/400 alone cannot authorize promotion. Record readiness without automatically promoting.

**Decisions** · Q4, Q25, Q32–34, Q39 · ADR 5

## Comments

- **The link is already public.** On 2027-01-01 the README and yashtandon.dev began linking to [airtight.fyi](https://airtight.fyi), before ticket 19. This ticket still covers the beta label, the error examples and promoting the game more widely.
- **From ticket 07.** [`reviewedReports()`](../../../src/reports/reports.ts) lists every reviewed report. Only those with `judgeError` are confirmed judge errors. Each one holds a player's words and a private case, and neither may be published. Write an original example that causes the same mistake. `npm run check:private` looks for private puzzle text but doesn't know what players wrote, so compare the example with the report yourself before publishing.
- **From [search and sharing](../../search-and-sharing/issues/01-search-and-sharing.md).** On 2027-01-01 the user chose to post the game publicly before ticket 19. Search engines can list it since then, so “Stay unlisted” above no longer applies. The label, the verdict counts and the examples are still to do.
- **From ticket 15.** `npm run check:pilot` refuses to play on days with real players, so check a new version on a separate rehearsal site without opening a second ledger.
- **From ticket 16.** An agent wrote the bakery, series, pool and train puzzles. Each one counts as reviewed, and can go in [`reviewed.json`](../../../puzzles/reviewed.json), once someone has played it without seeing its file and agrees with its targets. [Ticket 16](16-puzzle-rotation.md) says how.
