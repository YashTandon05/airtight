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

## Round 2 questions

These recommendations are open for discussion.

| Decision | Recommended starting point | Follow-up |
| --- | --- | --- |
| Q6. How big is a game? | A 15-word limit, puzzle-specific banned words, three tries, best score counts, ten hidden cases split evenly between allowed and banned. | Word counting, tied scores, early wins and when a try is spent |
| Q7. How much feedback helps? | Show up to two misses with reasons, one where the rule allows too much and one where it bans too much. | How to select examples and what to reveal at the end |
| Q8. When does a friend see the rule? | The sender can include the rule. The friend sees the score immediately and the wording after finishing. | Consent, link previews, access after the puzzle changes and retention |
| Q9. What if a case omits a fact? | Allow the action unless the facts establish a violation. | How to handle a rule that invents a reservation system, labels or other procedures |
| Q10. What if no new puzzle is ready? | Offer a previously reviewed puzzle and label the repeat. | Review process, release schedule and repeat selection |
| Q11. What happens at the spending limit? | Pause live judging and offer a clearly labeled demonstration with pre-scored rules for today. | How to prepare examples without making more paid calls at the limit |

### Scenarios to settle

- **Probing the hidden cases.** If every miss is revealed, “Allow everything” uncovers every banned target. “Ban everything” uncovers the rest. A player could then write a third rule with all the answers in hand.
- **Missing information.** A rule says “Only students with reservations may sit.” A case describes a seated student and says nothing about reservations. Under the proposed reading this is allowed. Change the case to say the student has no reservation and the same rule bans it.
- **Sharing before play.** A friend receives a perfect rule before opening the puzzle. A score-only preview lets them try independently. The design still needs to make it easy for them to compare wording afterward.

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

Once the play and evidence requirements are clear, settle what stays private, what a shared link reveals, what is saved, where scoring runs and what happens during a failure. Then choose the smallest architecture that supports the agreed experience and write acceptance examples for the first playable build.
