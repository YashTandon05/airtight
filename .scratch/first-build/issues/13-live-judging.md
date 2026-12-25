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
