# 12: Compare two OpenAI judges

**What to build:** Compare fresh readings against the same references. Select the cheapest suitable model.

**Blocked by:** 02 Record 100 human readings · 08 Enforce the $20 cap with simulated calls · 11 Rehearse fresh judge checks offline

**Status:** ready-for-agent

## Acceptance criteria

- [x] Before enabling calls, demonstrate the guarded provider boundary with a simulated transport. Bound prices and tokens, project testing costs including the later holdout, and stop if funds or a safe bound are unavailable.
- [ ] Use the same ten development rules with independent readings per model, one request per ten cases. Record the run count and compare against 100 blinded decisions. Three readings each would be 60 calls before retries. Charge every attempt to the $5 allowance.
- [ ] Report human agreement and disagreement, complete judgments, repeatability, paraphrase changes, missing or invalid answers, response times and actual total cost. Use the same checks for both candidates and document consequential errors.
- [ ] Record why the chosen candidate is the cheapest adequate option or why neither is suitable. Do not invent a numeric pilot threshold or spend beyond the cap. Preserve the comparison for future review.

**Decisions** · Q4, Q26, Q29–30, Q33, Q40 · ADRs 3–4, 6

## Comments

- **From ticket 09.** `dispatch` now takes `{ allowance: "testing" }`. Testing calls have no daily limit, but each one is given up on after 60 seconds.
- **From ticket 11.** Pass the [paid judge](../../../src/server/judge.ts) to [`evaluate`](../../../src/readings/evaluate.ts) with the puzzle, rules, run count and checked reference readings. Its `fresh` method shares preparation with play and dispatches against testing. Each settled call returns the charge in millionths of a dollar. Check `stopped` and `unconfirmed` before reporting a total.
- The [offline command](../../../scripts/check-judge.ts) opens a disposable ledger for synthetic examples. Real calls need the shared ledger. Preserve the fresh readings for ticket 02’s comparisons against the original references and the subset of rules. Reuse the agreement calculation on those readings so the comparisons cost nothing extra.

2026-12-26 — [Guarded comparison and cost plan](../../../docs/model-comparison.md) implemented. The [simulated requests](../../../src/server/openai.test.ts) and [comparison tests](../../../scripts/comparison.test.ts) cover the two models and all three reference comparisons. The maximum development cost is $1.156641. Including the larger holdout brings the required balance to $3.676641.

- The owner will set up Neon and OpenAI later. No paid calls have run. Keep the [portfolio item](../../../docs/portfolio.md#inspect-the-ai-engineering) open.
- After setup, verify prices and the shared ledger, run the paid comparison and review the private readings. Record the measured results, consequential errors and decision in the comparison document. One reader knew the goal and demo, and revised nine decisions after feedback. Preserve that limitation.
