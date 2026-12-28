# 14: Measure real play without rule text

**What to build:** Measure revisions, finishes, invites, resulting games, time to visible feedback and cost.

**Blocked by:** 06 Compare results with a friend · 13 Judge a new rule in live play

**Status:** done

## Acceptance criteria

- [x] Run a controlled game with a miss, a revision, a finish and a friend arriving through a shared result. Distinguish creating a link, an observable share action and a resulting game. Do not infer an invitation was delivered from a copy action.
- [x] Measure submission to visible feedback. Separate fresh judgments from reuse, record failures and cap refusals, and reconcile cost per game including retries against spending records without double counting shared judgments. Report available evidence on return play without retaining rule text.
- [x] Verify retained evidence after reset contains counts, outcomes, durations and costs without player wording, quotes, reconstructable explanations or private links. Distinguish rehearsals from actual player measurements.

**Decisions** · Q1, Q4–5, Q25, Q30 · ADRs 4–5

## Comments

- **From ticket 09.** Nothing records a failed reading or a refusal yet. `readRule` in [`judge.ts`](../../../src/server/judge.ts) is the one place that sees both. Count tries in `scored_tries`, because `submissions` now keeps failed ones too.
- **From ticket 06.** [Create link and Copy link](../../../app/share.tsx) are separate actions. Repeating a choice reuses its link. Opening the link sends a `viewResult` request, and finishing sends another. Count resulting games separately from these reads. Keep the URL fragment and request bodies out of measurements.
- **From ticket 10.** [Cleanup](../../../src/server/cleanup.ts) saves `daily_totals` before deleting the day. Players have at least one score. Submissions include failed attempts with distinct IDs. Links count creations. Divide `reading_ms` by `timed_judgments` for the mean time spent reading a rule that got a judgment. Measure visible feedback, failures, refusals and invitations separately. Keep new measurements free of wording, links and guest IDs at cleanup.
- **From ticket 13.** A [reload during judging](../../../app/play.tsx) can show the score through a page refresh. Count that feedback once. Several guests waiting for one reading can receive a failure from a single paid attempt. A wait can also end without a provider call. Reconcile charges against the ledger, including retries and unconfirmed bills.

### Local verification on 2026-12-28

Implemented on `ticket-14`. The [rehearsal](../../../docs/portfolio.md#measuring-play) plays the controlled game in two Chrome browsers on the production build, with local Postgres and simulated OpenAI replies. One player misses, revises and finishes. A friend opens their link, plays and gives up. `npm run measurements` counts the link, the copy and the resulting game apart. Its four paid calls match three judgments and one incomplete reading. The portfolio also says [what each number can’t show](../../../docs/portfolio.md#measuring-play), such as whether a copied link was ever sent.

[Random games](../../../app/api/tries/random-games.test.ts) compare the counts with every reply, every request the judge received and the ledger, after timeouts, collisions and an empty allowance. The [cleanup test](../../../src/server/cleanup.test.ts) reads every row left in every table once a day has been cleaned up. Only numbers, the judge’s version and the verdict a player chose to report remain.

Applying the [schema](../../../src/server/schema.sql) twice to a local PostgreSQL 17 database that `1f0af39` had played on kept its scores, link and totals. That version could still clean up a day this one had played, so it’s safe to roll back. A day that the old version opened or saved isn’t measured.

`npm run check` passed on `5a71966`. The embedded suite passed 282 tests, PostgreSQL passed 306 in each order and all 20 lock checks passed. The production build and Chrome suite passed 45 checks. Five practice-only checks skip the private puzzle. The private-text scan passed.

No paid requests, Neon access or deployment. The DNS problem noted in ticket 13 has been fixed since. No real player has been measured, so there is no evidence yet of anyone returning. [Ticket 15](15-unlisted-pilot.md) covers the hosted game and the first real players.

[CI passed on the merge `976e46e`](https://github.com/YashTandon05/airtight/actions/runs/52314056111) with PostgreSQL 17.

## Standards

Review of `7833723`, `ba28ded`, `e01589e` and `f1a831c` against `1f0af39` found three conflicts and fourteen suggestions. All were addressed in `5a71966`.

- A returning player was noted after the last midnight check, so a slow database could let a finished result out late and allow a report on a case nobody had been shown. The [scoring transaction](../../../src/server/game.ts) now settles that. A test holds it past midnight and reports the case while it waits.
- Two sentences credited the daily reset with the cleanup’s work, and “visible feedback” meant a moment in the glossary but a duration in the summary. The summary now prints **Time to feedback**.
- A reply could still depend on a count, because opening a link and discarding a reading saved theirs in the same transaction. Those are now [separate notes](../../../src/server/notes.ts) that can fail without the player noticing.
- “Failed readings” counted submissions, including some that never had a reading. The row is now **Failed submissions**.
- The rest covered comments, names, copied test setups and a setting that the tests didn’t pin.

## Spec

The review found two partial requirements, nine things that worked differently from what the ticket asked and no extra scope. Each test for a fix was also seen failing without it.

- Visitors who arrived after the budget ran out left no trace, although they are who the cap stops. Their page now says so, and each guest counts once.
- The old version couldn’t have cleaned up a day this one had played, because of a new foreign key. Each try now records how its score arrived, so the key is gone.
- Rehearsing made someone a returning player on the first real day. Only an earlier day of the same kind counts now.
- One page view from a server without the setting filed a day with real players as a rehearsal. A day now keeps its label only once someone has submitted a rule.
- A failure that ended after midnight had no reason, and a guest whose first submission had failed could count as arriving through a link.
- A retry hours later stretched the 95th percentile of fresh judgments, and a computer clock set back looked like an instant score. Retries are timed apart, and the server refuses a negative time.
- The copy measurement carried the link’s ID. It now names the kind of link.
- Three limits are explained in the portfolio instead. A guest who waited for a refused reading counts as a failure. A sender who opens their own link in a second browser looks like a friend. The rehearsal’s network limit was set by the test.

The standards review raised seventeen findings and the spec review raised eleven. The most serious were a finished result that could leave after midnight and rehearsals that counted as return play.
