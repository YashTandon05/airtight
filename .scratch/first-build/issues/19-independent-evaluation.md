# 19: Run the independent evaluation

**What to build:** Compare one fresh reading per rule with human decisions. Preserve the result even on failure.

**Blocked by:** 18 Seal 400 unseen human decisions

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Reserve every call under the testing allowance and cumulative cap. Count one fresh primary judgment per rule. Never improve the numerator with retries, stored results, repeat readings or the first 100 decisions.
- [ ] Report correct verdicts out of 400 and fully correct judgments out of 40. Missing answers never earn matches or shrink the denominator. Preserve the run configuration, failure details and cost.
- [ ] Verify that 387/400 fails and 388/400 meets the accuracy threshold. Twelve errors across twelve different rules can leave only 28/40 entire judgments correct.
- [ ] If the candidate falls short, stay unlisted. Keep the original result and collect fresh unseen examples after tuning against failures.

**Decisions** · Q29–30, Q33, Q39 · ADRs 3–4, 6

## Comments

- **From ticket 12.** The [development comparison](../../../docs/model-comparison.md) leaves room for 40 calls at the higher candidate’s maximum. Check the current prices, actual requests and remaining testing balance again before dispatch. Use the selected judge for a single fresh reading per rule. Keep the development command and both of its reference files out of the held-out run.
