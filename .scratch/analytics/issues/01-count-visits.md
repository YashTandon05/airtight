# Count visits to Airtight

**What to build** Add Vercel Web Analytics to the production game.

**Blocked by** None

**Status** done

## Acceptance criteria

- [x] Count visits without submitting a rule or sending game data.
- [x] Keep shared result identifiers and query strings out of page URLs.
- [x] Verify delivery on the production site with the daily number and date intact.

A production visit in a fresh Chrome profile sent one page view and received HTTP 200. The game showed its daily number. The analytics script skips automated browsers.
