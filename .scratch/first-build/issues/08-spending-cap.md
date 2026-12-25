# 08: Enforce the $20 cap with simulated calls

**What to build:** Race simulated charges against one ledger with $5 for testing and $15 for play.

**Blocked by:** 01 Replay one office fridge rule

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Bound the input, output and price for each call. Before dispatch, atomically reserve the maximum against both its allowance ($5 for setup and tests or $15 for play) and the $20 cumulative total. Neither allowance resets, borrows from the other or increases automatically.
- [ ] With 3¢ left, race two 2¢ requests. At most one proceeds. Exercise simultaneous test and play requests, allowance exhaustion and restart across midnight. A missing ledger or unknown price blocks dispatch.
- [ ] Settle known usage exactly once, including paid failures. A timeout with uncertain billing keeps its full reservation until reconciled. Require a new reservation for every retry and prevent unaccounted automatic retries.
- [ ] Demonstrate all pass and refusal paths with a simulated provider and isolated test data. No key or paid call is needed. Averages and sizing estimates never authorize payment.

**Decisions** · Q5, Q30–31 · ADR 6
