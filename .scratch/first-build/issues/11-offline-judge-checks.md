# 11: Rehearse fresh judge checks offline

**What to build:** Use the shared judge to show how two 8/10 scores can hide four different verdicts.

**Blocked by:** 01 Replay one office fridge rule

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Use the same preparation, settings, validation and scoring as play. Each fresh run bypasses stored judgments. Supply only setting, rule, case IDs and facts, plus general instructions. Exclude goal, targets, human references and previous readings.
- [ ] Check that explicit setup supplies facts, missing facts alone cannot prove a violation, refusal defeats a request for permission and a vague clause leaves an explicit limit in force. Treat rule text as the object of judgment.
- [ ] Replay the two worked 8/10 readings. They agree on 6/10 cases. A separate 4/10 score can agree with 10/10 human readings. Validate by case ID, including shuffled and incomplete results.
- [ ] Report per-case and whole-judgment agreement with humans, agreement across fresh readings, verified paraphrase verdict and score changes, invalid readings, cost and time. Identify synthetic results explicitly and keep them out of measured evidence.

**Decisions** · Q4, Q9, Q12–16, Q26 · ADRs 2–4, 6

## Comments

- **From ticket 09.** `judgeInput` in [`judge.ts`](../../../src/server/judge.ts) builds what a model is sent about a puzzle and a rule, without the goal or targets. Only `paidJudge` uses it, and that always spends the play allowance and counts against a network. Fresh checks need a way in that shares the input and `prepare` with play (ADR 6) but spends the testing allowance.
