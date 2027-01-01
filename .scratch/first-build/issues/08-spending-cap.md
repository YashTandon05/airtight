# 08: Enforce the $20 cap with simulated calls

**What to build:** Race simulated charges against one ledger with $5 for testing and $15 for play.

**Blocked by:** 01 Replay one office fridge rule

**Status:** done

## Acceptance criteria

- [x] Bound the input, output and price for each call. Before dispatch, atomically reserve the maximum against both its allowance ($5 for setup and tests or $15 for play) and the $20 cumulative total. Neither allowance resets, borrows from the other or increases automatically.
- [x] With 3¢ left, race two 2¢ requests. At most one proceeds. Exercise simultaneous test and play requests, allowance exhaustion and restart across midnight. A missing ledger or unknown price blocks dispatch.
- [x] Settle known usage exactly once, including paid failures. A timeout with uncertain billing keeps its full reservation until reconciled. Require a new reservation for every retry and prevent unaccounted automatic retries.
- [x] Demonstrate all pass and refusal paths with a simulated provider and isolated test data. No key or paid call is needed. Averages and sizing estimates never authorize payment.

**Decisions** · Q5, Q30–31 · ADR 6

## Comments

Implemented on 2026-12-25.

- The [spending guard](../../../src/server/spending.ts) reserves the most a call could cost before sending it. [Its tests](../../../src/server/spending.test.ts) use a simulated provider with made-up prices.
- Each call may read at most 16,000 bytes and write at most 4,000 tokens. Ticket 12 should confirm those limits suit the chosen models and add their real prices.
- The three-cent race and the double bill each repeat 20 times. On PostgreSQL 17 both fail when their row lock is removed. CI also runs `npm test` against a Postgres server and [passed on the merged commit](https://github.com/YashTandon05/airtight/actions/runs/51842280429).
- A new database refuses every paid call until someone opens [its ledger](../../../docs/running.md#the-20-cap) by hand. Testing and play must share that database, or each one would get its own $20.
- Provider adapters must turn off automatic retries and report usage for failed calls. Tickets 12 and 13 add the first real one.
- [Portfolio evidence](../../../docs/evidence.md#holding-the-20-cap) covers the cap and uncertain billing. The [combined checks for tickets 08–10](../../../docs/portfolio.md#try-it-without-credentials) passed on the ticket 10 merge.
