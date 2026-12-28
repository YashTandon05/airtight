# 14: Measure real play without rule text

**What to build:** Measure revisions, finishes, invites, resulting games, time to visible feedback and cost.

**Blocked by:** 06 Compare results with a friend · 13 Judge a new rule in live play

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Run a controlled game with a miss, a revision, a finish and a friend arriving through a shared result. Distinguish creating a link, an observable share action and a resulting game. Do not infer an invitation was delivered from a copy action.
- [ ] Measure submission to visible feedback. Separate fresh judgments from reuse, record failures and cap refusals, and reconcile cost per game including retries against spending records without double counting shared judgments. Report available evidence on return play without retaining rule text.
- [ ] Verify retained evidence after reset contains counts, outcomes, durations and costs without player wording, quotes, reconstructable explanations or private links. Distinguish rehearsals from actual player measurements.

**Decisions** · Q1, Q4–5, Q25, Q30 · ADRs 4–5

## Comments

- **From ticket 09.** Nothing records a failed reading or a refusal yet. `readRule` in [`judge.ts`](../../../src/server/judge.ts) is the one place that sees both. Count tries in `scored_tries`, because `submissions` now keeps failed ones too.
- **From ticket 06.** [Create link and Copy link](../../../app/share.tsx) are separate actions. Repeating a choice reuses its link. Opening the link sends a `viewResult` request, and finishing sends another. Count resulting games separately from these reads. Keep the URL fragment and request bodies out of measurements.
- **From ticket 10.** [Cleanup](../../../src/server/cleanup.ts) saves `daily_totals` before deleting the day. Players have at least one score. Submissions include failed attempts with distinct IDs. Links count creations. Divide `reading_ms` by `timed_judgments` for the mean time spent reading a rule that got a judgment. Measure visible feedback, failures, refusals and invitations separately. Keep new measurements free of wording, links and guest IDs at cleanup.
- **From ticket 13.** A [reload during judging](../../../app/play.tsx) can show the score through a page refresh. Count that feedback once. Several guests waiting for one reading can receive a failure from a single paid attempt. A wait can also end without a provider call. Reconcile charges against the ledger, including retries and unconfirmed bills.
