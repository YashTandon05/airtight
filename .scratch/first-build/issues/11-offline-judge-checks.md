# 11: Rehearse fresh judge checks offline

**What to build:** Use the shared judge to show how two 8/10 scores can hide four different verdicts.

**Blocked by:** 01 Replay one office fridge rule

**Status:** done

## Acceptance criteria

- [x] Use the same preparation, settings, validation and scoring as play. Each fresh run bypasses stored judgments. Supply only setting, rule, case IDs and facts, plus general instructions. Exclude goal, targets, human references and previous readings.
- [x] Check that explicit setup supplies facts, missing facts alone cannot prove a violation, refusal defeats a request for permission and a vague clause leaves an explicit limit in force. Treat rule text as the object of judgment.
- [x] Replay the two worked 8/10 readings. They agree on 6/10 cases. A separate 4/10 score can agree with 10/10 human readings. Validate by case ID, including shuffled and incomplete results.
- [x] Report per-case and whole-judgment agreement with humans, agreement across fresh readings, verified paraphrase verdict and score changes, invalid readings, cost and time. Identify synthetic results explicitly and keep them out of measured evidence.

**Decisions** · Q4, Q9, Q12–16, Q26 · ADRs 2–4, 6

## Comments

- **From ticket 09.** `judgeInput` in [`judge.ts`](../../../src/server/judge.ts) builds what a model is sent about a puzzle and a rule, without the goal or targets. Only `paidJudge` uses it, and that always spends the play allowance and counts against a network. Fresh checks need a way in that shares the input and `prepare` with play (ADR 6) but spends the testing allowance.

Implemented on 2026-12-26.

- [Reproduce the report](../../../docs/running.md#check-the-judge-offline) with `npm run check:judge`. Add `-- --request` to see the simulated provider’s input. The command ran in a clean local clone of `d76c767` with no private folder. It spent $0.
- The [submission test](../../../app/api/tries/judging.test.ts) sends the same request through play and two fresh checks. Only play saves a judgment. The fresh checks charge testing and leave the next guest’s score alone.
- The [worked examples](../../../docs/judge-checks.md#reproduce-the-examples) and [report tests](../../../scripts/judge-examples.test.ts) use synthetic readings. The 4/10 example checks arithmetic because the original library cases are missing. No model accuracy or live costs were measured.
- Review found that malformed run counts and repeated paraphrase pairs could distort the totals. The [evaluation tests](../../../src/readings/evaluate.test.ts) now check that both stop the run before any call. [Portfolio evidence](../../../docs/portfolio.md#inspect-the-ai-engineering) links the checks. Ticket 12 still owns the model comparison.
