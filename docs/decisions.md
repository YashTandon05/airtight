# Airtight decision record

## Direction

Build a daily game people enjoy thinking about and a portfolio project that demonstrates AI engineering. Start with a playable build before asking friends to test it. Read each rule the way an ordinary stranger would.

The six interviews below establish the product decisions. They take precedence over suggestions in the December 24 build plan. The [implementation specification](first-build.md) translates them into build steps and acceptance checks.

## Round 1 decisions

| Decision | Agreed direction |
| --- | --- |
| Q1. What makes this fun? | Find a loophole in your own rule, fix it in a few words, then share your rule and your result with friends. |
| Q2. What can a visitor play? | Only today's puzzle. Revisit an archive once there are enough past puzzles and an active audience. |
| Q3. What earns a perfect score? | Match all the [sealed cases](adr/0001-sealed-cases.md). A newly discovered loophole cannot revoke a win. |
| Q4. What should the portfolio demonstrate? | Fairness and reliability of the AI judge, plus a polished game with real players, fast feedback and low running costs. |
| Q5. How much can the first build cost? | $20 total, including judge experiments, tests and live play. Enforce the limit in the app. There is no daily or monthly reset. |

### What these decisions imply

- A friend should be able to compare wording as well as scores. The original score-only sharing proposal misses half of that experience.
- A newly discovered loophole and a judge error both leave an issued score intact. A confirmed judge error also informs the next version of the judge.
- The budget must cover concurrent activity. If three cents remain and a test and a live try could each cost two cents, at most one may proceed. Retries must also fit. A warning after both calls finish would be too late.

## Round 2 decisions

| Decision | Agreed direction |
| --- | --- |
| Q6. How big is a game? | Up to 15 words, puzzle-specific banned words, three tries, best score counts. Each puzzle has ten hidden cases with five allowed and five banned targets. |
| Q7. How much feedback helps? | While the player can revise, explain at most one case where the rule allows too much and one where it bans too much. |
| Q8. When does a friend see the rule? | Show the score immediately. The friend can see the rule only if the sender included it and the friend has finished the puzzle. |
| Q9. What if a case omits a fact? | [Allow the action unless the facts establish a violation.](adr/0002-missing-facts.md) |
| Q10. What if no fresh puzzle is ready? | Bring back a previously reviewed puzzle. Work on fresh AI-generated puzzles once the rest of the game is built. |
| Q11. What happens at the spending limit? | When another paid judgment would exceed the remaining budget, give new visitors a clearly labeled demo of today's puzzle using pre-scored examples. |

The [play examples](play-examples.md) turn these decisions into checks for a future build. The game needs a reviewed puzzle and scored examples ready before it can offer the fallback experience. AI puzzle generation can wait.

## Round 3 decisions

| Decision | Agreed direction |
| --- | --- |
| Q12. What does the judge see? | Provide the setting, rule and case facts. Keep the goal and targets hidden. [Code scores the verdicts.](adr/0003-separate-judging-and-scoring.md) |
| Q13. Does explicit setup take effect? | Yes. A rule directing that each lunch be labeled with its owner's name establishes that Jo's lunch bears Jo's name. |
| Q14. Does asking imply permission? | In “Ask before taking someone else's food,” taking the food after an explicit refusal is banned. |
| Q15. What weight do vague clauses have? | “Share seats fairly” adds no independent restriction. A separate 30-minute limit still applies. |
| Q16. How do repeat submissions work? | [Reuse the first valid judgment](adr/0004-reuse-live-judgments.md) for identical wording on the same daily puzzle. Judge paraphrases independently. Work toward the same verdicts on fresh, independent readings. |
| Q17. What if a judgment was wrong? | People play without accounts. Leave issued scores and shared results alone. Use verified mistakes to improve future games. |
| Q18. When does play end? | A perfect score, the third scored try or giving up the remaining tries ends play. A friend who finishes early can see the sender's rule if the sender included it. |

Q9 and Q13 work together. A required setup supplies facts about the world. A condition for permission alone supplies no evidence that anyone fulfilled it. See the [worked examples](play-examples.md).

## Round 4 decisions

| Decision | Agreed direction |
| --- | --- |
| Q19. How is a guest recognized? | Remember progress in one browser. Accept fresh starts elsewhere and limit paid requests separately. |
| Q20. Can someone give up before playing? | Require at least one scored try and explicit confirmation before giving up the rest. |
| Q21. What does the finished view show? | All ten cases with the best rule's results, plus an optional reveal of one verified 10/10 rule. This also applies after giving up. |
| Q22. What gets shared after a tie? | Show the score sequence and highlight the best score. Let the sender optionally include one of the tied best rules. |
| Q23. What defines a day? | One worldwide reset at midnight Pacific time. |
| Q24. What happens to yesterday's link? | Expire the whole link at reset. Neither the score nor the rule remains available through it. |
| Q25. Which rules may be kept for judge improvement? | Retain only examples explicitly submitted through “I disagree.” Keep other performance statistics without rule text. [Sharing and review are separate permissions.](adr/0005-sharing-and-review.md) |

The [play examples](play-examples.md) cover a canceled surrender, a tie, an expired link, a repeated puzzle and a player sharing one rule while reporting another.

## Round 5 decisions

| Decision | Agreed direction |
| --- | --- |
| Q26. Which architecture? | Use [one Next.js and TypeScript project](adr/0006-shared-judge.md) for the game, server and judge tests. Keep shared state in Postgres. |
| Q27. Who gets paid judging during the pilot? | Anyone with the public link can play. Apply request limits and the $20 cap. No invitation code. |
| Q28. May a provider process player rules? | Yes. Give a brief notice before play. Only explicit “I disagree” reports can contribute player wording to Airtight's evaluation set. |
| Q29. How much human evidence? | Begin with 10 varied rules and 100 human case decisions for the unlisted pilot. Expand to 50 rules and 500 decisions before broad promotion. |
| Q30. How do we choose a judge? | Allocate $5 to setup and tests and $15 to play. Compare a small and a stronger model and choose the cheapest that passes. The active cap stays at $20. |
| Q31. How do failures affect play? | Only a completed score uses a try. Preserve earlier scores, allow confirmed surrender after a score and keep the demo separate. |
| Q32. Which puzzles come first? | Complete one puzzle end to end, then bring the total to five reviewed puzzles and rotate them until more are ready. |

See the [first build plan](first-build.md) for the request flow, spending controls and pilot checks. A further $30 is a possibility if the evidence justifies it. It is outside the current cap.

## Round 6 decisions

| Decision | Agreed direction |
| --- | --- |
| Q33. When do we distribute the link? | Share the unlisted link after 100 human checks. Anyone with it can play. Complete all 500 checks and meet Q39 before promoting it widely. On 2027-01-01 the README and yashtandon.dev began linking to [airtight.fyi](https://airtight.fyi), before those checks were complete. Later that day the user chose to post it publicly and let search engines list it without waiting for them. |
| Q34. What should the game look like? | Use illustrations that change with the puzzle. Airtight must remain recognizable across different settings. Save the detailed identity work for a later Impeccable session. |
| Q35. What do we play first? | The office fridge. Protect individual lunches while allowing people to share food. |
| Q36. What counts as a word? | Split at hyphens, slashes and boundaries between letters and digits. Count “atleast” as two words. Check explicit banned forms and enforce both 15 words and 120 characters. |
| Q37. What happens on a duplicate? | Every deliberate submission that earns a score spends a try, even when its judgment is reused. Retrying the delivery of one submission cannot spend another try. |
| Q38. What happens to a pending judgment at midnight? | Show the old day's score once. No new share link is available for it. Preserve all of the new day's tries. |
| Q39. How accurate should the judge be before wider release? | Require at least 388/400 correct verdicts (97%) on the unseen set, a visible beta label and public examples of judge errors. |
| Q40. Which providers do we target? | Vercel for hosting, Neon for Postgres and a comparison between a small and a stronger OpenAI model. |

The [judge checks](judge-checks.md) distinguish human agreement from player scores. The [play examples](play-examples.md) cover repeat submissions, network retries and the last seconds of the day.

## Portfolio evidence

Keep the [target, verdict and reference verdict](../GLOSSARY.md) distinct. Compare the judge's verdicts with the puzzle's targets to score a rule. Compare the same verdicts with human readings to measure judge reliability. The [library example](library-example.md) shows the difference.

The [judge checks](judge-checks.md) show how two fresh readings can give the same score while disagreeing on four cases. The [development comparisons](model-comparison.md) record why we first chose Sol over Luna and then chose Terra, which matched Sol’s judgments for less than half the cost.

The portfolio should answer four questions with measured results.

| Question | Evidence to collect |
| --- | --- |
| Would a human make the same call? | Check individual verdicts and count entire tries where every verdict matches a human reading. Record when human readers disagree. |
| Does phrasing change the result? | Compare the same rule across fresh runs, then compare paraphrases that two readers agree mean the same thing. |
| Do people enjoy revising and sharing? | Observe whether players revise after a miss, finish the puzzle and invite a friend. Separate an invitation sent from one that leads to a game. |
| Is it fast and affordable? | Measure time from submission to visible feedback and total cost per game, including retries. Report saved results separately from fresh judgments. |
