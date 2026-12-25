# How to check the judge

If two friends submit the same rule, they should get the same judgment. In a live game, the first valid reading supplies the result for both. The engineering question is whether the judge would reach the same conclusions if it read the rule again from scratch.

## Two runs can score 8/10 and disagree on four cases

This is an invented example. Each row lists the cases marked banned. The remaining cases are allowed.

| Reading | Banned cases | Misses against the puzzle targets | Player score |
| --- | --- | --- | --- |
| Puzzle targets | 2, 4, 6, 8, 10 | — | — |
| Fresh reading A | 2, 4, 6, 8, 9 | 9, 10 | 8/10 |
| Fresh reading B | 2, 4, 6, 7, 10 | 7, 8 | 8/10 |

The readings agree on cases 1–6 and differ on 7–10. That gives 6/10 agreement despite equal scores. To decide which reading is more accurate, we need a human interpretation of the rule for each case. The puzzle targets alone cannot tell us.

## Proposed checks

| Question | How to check | What to report |
| --- | --- | --- |
| Do friends get the same result? | Submit identical wording for the same daily puzzle through two guest sessions, including simultaneous submissions. | Whether both received the same ten verdicts and score. |
| Is the judge repeatable? | Bypass stored judgments. Have the same judge read the same rule and cases independently several times. Compare by case ID. | Agreement by case and the fraction of rules for which every verdict stayed the same across all readings. |
| Does the judge read the rule correctly? | Have humans record [reference verdicts](../GLOSSARY.md) before seeing any model output. Separate examples where the readers disagree. | Agreement with the references by case and the fraction of whole judgments with all ten verdicts correct. |
| Does rewording change the reading? | Have a person verify that two versions mean the same thing. Judge each independently against the same cases. | Cases that changed, how often scores changed and examples of the differences. |

## Building the reference set

Begin with ten varied rules. For each one, record how a human reads it against ten cases before looking at any model output. Include at least one rule that allows too much, one that bans too much, explicit setup, a missing fact and a rule that should earn a perfect score. That gives 100 human decisions.

Expand to 50 rules and 500 human decisions in total. Repeating a model call three times measures consistency against the same ten decisions. It does not create 30 new human decisions.

The proposed split for Q39 keeps the next 40 rules out of development. Select the prompt and model on the initial examples, then freeze both for the 400 unseen decisions. If the target is 99%, the judge must match at least 396. Also report how many of the 40 rules had no wrong verdicts. If the results motivate another round of tuning, disclose that reuse and collect new unseen examples before claiming an independent result.

## Evidence boundaries

- Send the judge the setting, rule, case facts and judging instructions. Keep the puzzle goal, targets, human reference verdicts and earlier judgments out of the request.
- Use the [agreed examples](play-examples.md) as checks when revising the judge. Only player examples explicitly submitted through “I disagree” may be kept for later evaluation. Sharing a result grants no such permission. Review a report before treating it as evidence of an error.
- Keep examples used for tuning separate from unseen examples used to estimate accuracy. Report the number of rules, cases and fresh runs alongside any percentages.
- Count paid evaluation calls against the same $20 budget as live play. Run repeatability checks separately from the player's submission. A stored result contributes no new evidence about model repeatability.

These checks have not run against a live model. Neither the illustrative table nor the [library walkthrough](library-example.md) is a measured judge result.
