# 13: Judge a new rule in live play

**What to build:** Judge original wording with the chosen daily version and spend only from the play allowance.

**Blocked by:** 09 Handle limits and failed judgments · 12 Compare two OpenAI judges

**Status:** done

## Acceptance criteria

- [x] Before submitting, tell players OpenAI reads the rule, advise against personal details, explain explicit review consent and link the provider’s data policy. Avoid promising that provider copies expire at midnight.
- [x] Pin one judge version per daily puzzle. Use the same TypeScript judge as evaluation with the $15 play allowance. Keep the goal, targets, references and earlier judgments out of every model request. Protect credentials and private cases from the browser.
- [x] Score only a complete, valid ten-verdict judgment with reasons. Run a new rule, a deliberate duplicate and a paraphrase through the public play flow. Reuse only the first valid identical reading.
- [x] Verify request limits, budget refusal, retained charges on failure, limited feedback and the separate demo against controlled failures. Never enable an unguarded retry or repeatability test during play.

**Decisions** · Q12, Q16, Q26–28, Q30–31, Q40 · ADRs 3–4, 6

## Comments

- **From ticket 09.** Wrap the chosen provider in [`paidJudge`](../../../src/server/judge.ts), register it in `judges` under its version and have `openToday` open games with that version. `paidJudge` already leaves the goal and targets out. Keep an old version registered until its last day is over, because the page asks it whether the money ran out.
- `dispatch` gives up after 60 seconds, so set the client's own timeout below that. Nothing logs a failed call yet, and a provider's error message may quote the rule.
- The editor still says that local play uses fixed readings. The notice before the first submission has to replace that.
- Live readings are slow enough for a player to reload during one. The page then shows the old tries and has lost the submission ID, so submitting the same rule again spends a second try. Fixed readings are too fast to show this.
- Guests who submit the same new wording take turns. If the provider hangs, each one waits a minute for the last, so the fifth passes the 300 seconds [Vercel allows by default](https://vercel.com/docs/functions/configuring-functions/duration). Nobody loses a try, but every turn holds a reservation.
- **From ticket 07.** If the last score arrives while a player has the report form open, the results replace the page and the form closes without sending anything. They can still report that verdict from the results. Fixed readings are too fast to show this. Consider waiting for the form to close before showing the results.
- **From ticket 12.** [`openAIJudge`](../../../src/server/openai.ts) already wraps `paidJudge`. Register the chosen model with the server key and the same shared Postgres ledger. Keep its instructions, request settings and scoring version in sync with the [comparison](../../../docs/model-comparison.md). The comparison’s holdout allowance applies only to testing.
- **2026-12-28.** Use `gpt-6.2-sol` with the settings and scorer tested at `f5e3451`. The [comparison](../../../docs/model-comparison.md#what-changed-a-score) found five incorrect win decisions with Luna. Sol’s median dispatch through settlement took 6.496 seconds. Check recovery during that wait. The comparison left the entire $15 play allowance available.

### Local verification on 2026-12-28

Implemented on `ticket-13`. The [rehearsal](../../../docs/portfolio.md#judging-new-wording) used the production build, Chrome, local Postgres and simulated OpenAI replies. A new rule, a deliberate repeat and a paraphrase used three tries and two requests. The [route checks](../../../app/api/tries/live.test.ts) verify the request contents, both balances, withheld feedback, rejected readings and the demo. The [concurrency checks](../../../app/api/tries/judging.test.ts) also cover request limits and late scores.

The first visit pins `gpt-6.2-sol-v1` with both server credentials, otherwise `fixed-v1`. The model settings, instructions and scorer match `f5e3451`. Reapplying the [schema](../../../src/server/schema.sql) twice on a local PostgreSQL 17.5 database upgraded from `c314a12` kept its score, open ledger, charge and reservation. Apply it to the shared database before running this version. The new `submissions.waiting_until` holds a deadline for a guest waiting on a reading.

`npm run check` passed on `f335d2c`. The embedded suite passed 259 tests, PostgreSQL passed 279 in each order and all 18 lock checks passed. The production build and Chrome suite passed 39 checks. Five practice-only checks skip the private puzzle. The private-text scan passed.

No paid requests, Neon access or deployment. DNS remains unresolved. [Ticket 15](15-unlisted-pilot.md) covers hosted verification.

[CI passed on the merge `9b95a4b`](https://github.com/YashTandon05/airtight/actions/runs/52286539372) with PostgreSQL 17.

## Standards

Review of `8c2c00a` and `7250ef2` against `c314a12` found four conflicts and two suggestions. All were addressed in `f335d2c`.

- A guest waiting for a reading at midnight could lose the score. The [reset check](../../../src/server/game.ts) now stops a new call while allowing an accepted submission to receive its score once.
- A waiter could start another paid reading if the first claim vanished during a lookup. It now checks for a saved judgment without paying again.
- Removing the key could hide the demo after the allowance ran out. The [budget check](../../../src/server/judge.ts) now needs only the ledger and the request bound.
- A generated reason could quote a different sealed case in full. The game rejects that reading. This guard catches quotations. A paraphrase could still slip through.
- The HTTP tests and Chrome now use one [simulated reply](../../../tests/openai-response.ts). The code distinguishes the shared claim’s expiry from the request’s wait deadline.

## Spec

The review found four issues and no extra scope. All four have regression tests.

- A reason quoting an unseen case could expose it before finish. The [controlled reply](../../../app/api/tries/live.test.ts) now earns no score and keeps the charge.
- A [reload](../../../app/api/tries/judging.test.ts) could miss a claim before it committed. The progress read now checks the guest lock too.
- A shared failure could bill a waiter a second time. A test now releases the failed claim immediately after the conflict.
- A guest waiting across midnight could get an expiry error. Two guests now receive only their late score, with no new paid request.

The standards review raised six findings and the spec review raised four. The most serious issue in each was disclosure of a hidden case before finish.
