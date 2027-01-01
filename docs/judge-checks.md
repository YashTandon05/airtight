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

## Reproduce the examples

Run [the offline check](running.md#check-the-judge-offline) in a public clone. The [simulated provider](../scripts/judge-examples.ts) supplies scripted answers. It returns reading B in reverse order. The [scorer](../src/game/score.ts) requires one allowed or banned verdict with a reason for each case ID and awards one point for each match with a target. The [evaluation](../src/readings/evaluate.ts) compares the same verdicts by ID with independent reference verdicts or with each other.

| Synthetic check | What to look for |
| --- | --- |
| One rule read twice | Both scores are 8/10. Cases 7, 8, 9 and 10 change. The rule fails the check for a fully repeatable judgment. This example has no human references. |
| [The library calculation](library-example.md) | The 4/10 reading agrees with the supplied reference on 10/10 cases. The original case descriptions are missing, so this checks arithmetic only. |
| Six study room rules | Five whole judgments agree with the simulated references. One planted mistake leaves 59 of 60 verdicts in agreement. |
| One nine-verdict reply | The report counts the invalid reading, its time and its simulated charge. It earns no score. |

The study room follows the [agreed examples](play-examples.md#reading-a-rule). Labeling lunches supplies a fact. Silence about a reservation cannot prove a violation. Sam asks Jo for permission and hears “no”, so Sam cannot take Jo’s food. Both versions of the time limit ban a 40-minute stay.

The simulated judge makes one mistake when “30 minutes” becomes “half an hour”. It treats “fairly” as a limit on the number of seats, so it bans case 7 and the score falls from 7 to 6. The fixture marks the pair equivalent. A real comparison needs human verification.

Run `npm run check:judge -- --request` to see the model settings, instructions and input for the last study room rule. The [shared judge](../src/server/judge.ts) gives the provider only the setting, rule, case IDs and situations alongside general instructions. Even a rule that tells the judge what to answer stays in the rule field. The [submission test](../app/api/tries/judging.test.ts) saves a judgment in play, requests two fresh readings of the same words, then checks that another guest still gets the saved judgment.

Each fresh reading goes through the spending guard under testing. The rehearsal opens its own temporary ledger in memory and discards it on exit. The two cents on the report come from invented prices and usage. Time covers local dispatch through settlement. The command spends nothing and contributes no evidence to either stage of human review.

### How to read the counts

- Human agreement counts every attempted reading against one reference per case. An invalid reading earns zero matches and stays in the denominator. Whole-judgment agreement requires all ten verdicts to match the references.
- Repeatability counts each case once per rule with at least two readings. Every reading must agree. An invalid reading prevents the rule from earning repeatability credit. Changed case IDs require complete readings.
- Paraphrases marked equivalent are compared within the same run number. Each pair needs two distinct rules and one decision about their meaning. If either reading is invalid, the comparison is counted separately. A verdict change can leave the score unchanged.
- A refused call stops the run and preserves earlier results. Unconfirmed charges stay separate from the sum of settled bills.

## What to measure

| Question | How to check | What to report |
| --- | --- | --- |
| Do friends get the same result? | Submit identical wording for the same daily puzzle through two guest sessions, including simultaneous submissions. | Whether both received the same ten verdicts and score. |
| Is the judge repeatable? | Bypass stored judgments. Have the same judge read the same rule and cases independently several times. Compare by case ID. | Agreement by case and the fraction of rules for which every verdict stayed the same across all readings. |
| Does the judge read the rule correctly? | Have humans record [reference verdicts](../GLOSSARY.md) before seeing any model output. Separate examples where the readers disagree. | Agreement with the references by case and the fraction of whole judgments with all ten verdicts correct. |
| Does rewording change the reading? | Have a person verify that two versions mean the same thing. Judge each independently against the same cases. | Cases that changed, how often scores changed and examples of the differences. |

## Two stages of human review

### Unlisted pilot

Have a person label ten varied rules against ten cases each before seeing the models' answers. Include rules that allow too much, rules that ban too much, explicit setup, missing facts and a rule that should earn a perfect score. The reference for each case is how the rule reads, even when that differs from what the puzzle author wants.

These 100 human decisions are for development. Compare a small and a stronger OpenAI model on identical inputs. Record cost, response time, missing or invalid answers, agreement with humans and differences across fresh runs. Use these results to choose a candidate and fix errors. The unlisted link may be shared after the 100 checks and the [pilot checks](first-build.md) are complete.

### Wider beta

Add 40 rules with ten human decisions each, keeping those 400 rule–case pairs out of development. Keep closely related paraphrases together so development examples cannot reveal the held-out answers. Resolve ambiguous references with a second reader before running the evaluation. This brings the total to 50 rules and 500 decisions.

Record the model, settings, judging instructions and scoring version before the held-out run. Use one fresh judgment per rule for the primary result. Each of the 400 decisions counts once. Repeats, stored judgments and the first 100 decisions cannot improve this numerator. Missing verdicts cannot count as matches or shrink the denominator.

| Evidence | Condition for broad promotion |
| --- | --- |
| Human agreement | At least **388 of 400** held-out verdicts agree with the reference readings. 388 passes at 97%. 387 falls short. |
| Beta status | The player can see that the game is in beta. |
| Public error examples | Show verified failures using original, publishable examples. Explain the expected reading, what the judge did and what changed or remains open. |

Meet all three conditions before broad promotion. Also publish how many of the 40 judgments matched humans on all ten cases. With 12 mistakes spread over 12 different rules, even 388 correct verdicts could mean only 28 completely correct judgments.

If the result falls short, keep the pilot unlisted. After tuning against a failure, collect fresh unseen examples for the next independent evaluation. Preserve the original result in the evaluation history.

On 2027-01-01 the user chose to post the game publicly before this review ([Q33](decisions.md)). The review, the beta label and the error examples are still to come in [ticket 19](../.scratch/first-build/issues/19-independent-evaluation.md) and [ticket 20](../.scratch/first-build/issues/20-wider-beta.md).

## Public examples and player privacy

Use an authored example that actually reproduces the error. A player who submits “I disagree” permits review. Publishing their text is outside that permission. Exclude private case descriptions, share links and player identifiers. If the final run has no errors, report that accurately and distinguish any verified examples from earlier judge versions.

## Evidence boundaries

- Send the judge the setting, rule, case facts and judging instructions. Keep the puzzle goal, targets, human reference verdicts and earlier judgments out of the request.
- Use the [agreed examples](play-examples.md) as checks when revising the judge. Only player examples explicitly submitted through “I disagree” may be kept for later evaluation. Sharing a result grants no such permission. Review a report before treating it as evidence of an error.
- Keep examples used for tuning separate from unseen examples used to estimate accuracy. Report the number of rules, cases and fresh runs alongside any percentages.
- Count paid evaluation calls against the $5 testing allowance within the $20 cap. Run repeatability checks separately from the player's submission. A stored result contributes no new evidence about model repeatability.

The [development comparisons](model-comparison.md) report 120 paid judgments against two people’s readings of the same 100 rule–case pairs and explain the choice of Terra for the pilot. The illustrative table and [library walkthrough](library-example.md) are synthetic.
