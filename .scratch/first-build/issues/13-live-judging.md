# 13: Judge a new rule in live play

**What to build:** Judge original wording with the chosen daily version and spend only from the play allowance.

**Blocked by:** 09 Handle limits and failed judgments · 12 Compare two OpenAI judges

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Before submitting, tell players OpenAI reads the rule, advise against personal details, explain explicit review consent and link the provider’s data policy. Avoid promising that provider copies expire at midnight.
- [ ] Pin one judge version per daily puzzle. Use the same TypeScript judge as evaluation with the $15 play allowance. Keep the goal, targets, references and earlier judgments out of every model request. Protect credentials and private cases from the browser.
- [ ] Score only a complete, valid ten-verdict judgment with reasons. Run a new rule, a deliberate duplicate and a paraphrase through the public play flow. Reuse only the first valid identical reading.
- [ ] Verify request limits, budget refusal, retained charges on failure, limited feedback and the separate demo against controlled failures. Never enable an unguarded retry or repeatability test during play.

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
