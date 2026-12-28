# 12: Compare two OpenAI judges

**What to build:** Compare fresh readings against the same references. Select the cheapest suitable model.

**Blocked by:** 02 Record 100 human readings · 08 Enforce the $20 cap with simulated calls · 11 Rehearse fresh judge checks offline

**Status:** done

## Acceptance criteria

- [x] Before enabling calls, demonstrate the guarded provider boundary with a simulated transport. Bound prices and tokens, project testing costs including the later holdout, and stop if funds or a safe bound are unavailable.
- [x] Use the same ten development rules with independent readings per model, one request per ten cases. Record the run count and compare against 100 blinded decisions. Three readings each would be 60 calls before retries. Charge every attempt to the $5 allowance.
- [x] Report human agreement and disagreement, complete judgments, repeatability, paraphrase changes, missing or invalid answers, response times and actual total cost. Use the same checks for both candidates and document consequential errors.
- [x] Record why the chosen candidate is the cheapest adequate option or why neither is suitable. Do not invent a numeric pilot threshold or spend beyond the cap. Preserve the comparison for future review.

**Decisions** · Q4, Q26, Q29–30, Q33, Q40 · ADRs 3–4, 6

## Comments

- **From ticket 09.** `dispatch` now takes `{ allowance: "testing" }`. Testing calls have no daily limit, but each one is given up on after 60 seconds.
- **From ticket 11.** Pass the [paid judge](../../../src/server/judge.ts) to [`evaluate`](../../../src/readings/evaluate.ts) with the puzzle, rules, run count and checked reference readings. Its `fresh` method shares preparation with play and dispatches against testing. Each settled call returns the charge in millionths of a dollar. Check `stopped` and `unconfirmed` before reporting a total.
- The [offline command](../../../scripts/check-judge.ts) opens a disposable ledger for synthetic examples. Real calls need the shared ledger. Preserve the fresh readings for ticket 02’s comparisons against the original references and the subset of rules. Reuse the agreement calculation on those readings so the comparisons cost nothing extra.

2026-12-26 — [Guarded comparison and cost plan](../../../docs/model-comparison.md) implemented. The [simulated requests](../../../src/server/openai.test.ts) and [comparison tests](../../../scripts/comparison.test.ts) cover the two models and all three reference comparisons. The maximum development cost is $1.156641. Including the larger holdout brings the required balance to $3.676641.

- The owner will set up Neon and OpenAI later. No paid calls have run. Keep the [portfolio item](../../../docs/portfolio.md#inspect-the-ai-engineering) open.
- After setup, verify prices and the shared ledger, run the paid comparison and review the private readings. Record the measured results, consequential errors and decision in the comparison document. One reader knew the goal and demo, and revised nine decisions after feedback. Preserve that limitation.

### Paid comparison on 2026-12-28

The [measured results](../../../docs/model-comparison.md) at `f5e3451` resolve the remaining finding. All 60 attempts settled against testing for $0.141034. The private archive holds the plan, individual readings, report and second reader check. Both readers agreed on the final 100 decisions and confirmed both paraphrase pairs.

Choose GPT-6.2 Sol for the pilot. Luna would have awarded two undeserved wins and denied three deserved ones. Sol matched both readers on every judgment. The [portfolio](../../../docs/portfolio.md#inspect-the-ai-engineering) links the evidence. Ticket 13 owns live play.

## Standards

Review of `cb7c2ef` against `29bfaf7` found three issues and two suggestions. All five were addressed.

- The [adapter](../../../src/server/openai.ts) accepted unpriced model names sharing a prefix with the requested model. It now checks the exact returned name.
- The [command test](../../../scripts/comparison.test.ts) could repeat private command output on failure. It now compares booleans.
- The [summary](../../../scripts/comparison.ts) labeled changed pairs as changed verdicts. It now counts both.
- The review also suggested consolidating credential checks and naming the holdout amount’s units. The adapter now shares a single access check, and the guard names the amount in millionths of a dollar.

Review of `f033778` found one minor issue. The dated result was outside Comments. It now appears under Comments as the [issue tracker](../../../docs/agents/issue-tracker.md) requires. The reviewer checked the public diff only.

## Spec

- At the first review the live comparison and model decision awaited setup. The [portfolio standard](../../../docs/decisions.md#portfolio-evidence) required a second reader to confirm the paraphrases. The first reader’s prior knowledge limits how far the results generalize.
- A failed settlement lost known usage. The private record now keeps it beside the same request ID sent to OpenAI, with no settled charge.
- An overrun could allow more calls. The guard now records the reported charge and the comparison stops after an input or output overrun.
- A paraphrase could change several verdicts at once. A test now changes two verdicts in one pair and checks the counts separately.

The first review had five standards findings and four spec findings. The most consequential were accepting an unpriced model and missing measured evidence for selection.

Review of `f033778` found no gaps in the blinded comparison, treatment of revisions, spending limit or rationale for Sol. The reviewer checked the published arithmetic and evaluation code. The private results and ledger were verified separately during the run.

The results review had one standards finding about comment placement, now fixed, and no spec findings.
