# Airtight design

## Direction

Build a daily game people enjoy thinking about and a portfolio project that demonstrates AI engineering. Start with a playable build before asking friends to test it. Read each rule the way an ordinary stranger would.

The December 24 build plan supplies examples and proposals. The decisions below take precedence. Implementation starts once the design is confirmed.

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
- A new loophole and a mistaken judgment on an existing case are different issues. The first leaves the score alone. We still need a policy for the second.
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

## Round 3 questions

These recommendations are open for discussion. The examples below are invented to test the design.

| Decision | Recommended starting point | What it changes |
| --- | --- | --- |
| Q12. What does the judge see? | Provide the setting, rule and case facts. Keep the goal and targets hidden and compute the score in code. | Separation of judging from scoring |
| Q13. Does explicit setup take effect? | If a rule directs that each lunch be labeled with its owner's name, assume Jo's lunch is labeled Jo. Sam taking it breaks a named-person-only rule. | Whether a player can introduce a system the case author never mentioned |
| Q14. Does asking imply permission? | In “Ask before taking someone else's food,” an explicit refusal means taking it is banned. | How far everyday meaning extends beyond the literal words |
| Q15. What weight do vague clauses have? | “Share seats fairly” adds no testable condition. Keep a separate 30-minute limit in force. | Treatment of subjective terms in otherwise concrete rules |
| Q16. How do repeat submissions work? | Reuse the first valid judgment for identical wording on the same puzzle. Judge paraphrases independently and compare them. | Matching rules, handling revisions and measuring consistency |
| Q17. What if a judgment was wrong? | After review, correct all affected results without lowering anyone's score. | Review authority, corrections and previously shared scores |
| Q18. When does play end? | Finish on a perfect score or the third scored try, whichever comes first. | When feedback can expand and a friend can see an included rule |

Q9 covers unknown facts. Q13 tests whether players can establish a new fact by defining how a system works. Q3 protects a win from a newly invented case. Q17 concerns a mistake on a case that counted from the start.

## Later decisions

### Evidence and fairness

Keep the [target, verdict and reference verdict](../GLOSSARY.md) distinct. Compare the judge's verdicts with the puzzle's targets to score a rule. Compare the same verdicts with human readings to measure judge reliability. The [library example](library-example.md) shows the difference.

Saving a judgment can make a repeated rule receive the same result. Testing whether the judge independently gives that result requires fresh readings. No live judge results, costs or timing measurements are available yet.

For the portfolio, consider collecting four kinds of evidence before choosing numerical targets.

| Question | Evidence to collect |
| --- | --- |
| Would a human make the same call? | Check individual verdicts and count entire tries where every verdict matches a human reading. Record when human readers disagree. |
| Does phrasing change the result? | Compare the same rule across fresh runs, then compare paraphrases that two readers agree mean the same thing. |
| Do people enjoy revising and sharing? | Observe whether players revise after a miss, finish the puzzle and invite a friend. Separate an invitation sent from one that leads to a game. |
| Is it fast and affordable? | Measure time from submission to visible feedback and total cost per game, including retries. Report saved results separately from fresh judgments. |

### Delivery

- **Play.** Settle word counting, banned forms, ties, feedback selection, the finished view and how invalid or failed submissions affect tries.
- **Sharing.** Decide what identifies a finished player, what happens to yesterday's links, and how long to retain shared wording.
- **Publishing.** Choose the day boundary and repeat policy. Decide how to prepare examples for each daily puzzle and what a player mid-game sees if the budget runs out.
- **Engineering.** Once those choices are clear, choose the smallest architecture that supports them and define the tests for the first build.
