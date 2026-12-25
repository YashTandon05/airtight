# Airtight design

## Direction

Build a game people enjoy thinking about and a portfolio project that demonstrates AI engineering. Start with a playable build before asking friends to test it. Read each rule the way an ordinary stranger would.

The December 24 build plan distinguishes these choices from its author's suggestions. The interviews below settle the remaining decisions. Implementation starts once the design is confirmed.

## First round

These are open choices. The middle column records recommendations for discussion.

| Decision | Starting proposal | What it changes |
| --- | --- | --- |
| What makes a win satisfying? | Discover a loophole and close it with a better rule. | Feedback, retry limits, word limits and what to show at the end |
| What can a visitor play months later? | A small collection of hand-checked puzzles available anytime. | Navigation, repeat play, publishing cadence and how much puzzle writing is needed |
| What does a perfect score mean? | The rule passes all cases fixed before play. | Which cases count, whether scores can change and what the judge is allowed to see |
| What should the portfolio prove? | Demonstrate where the judge agrees with human readers and where equivalent wording changes its answer. | Reference readings, evaluations, measurements and the public demo |
| How much can the first version cost? | Cap all model experiments and play at $20 total. | Model selection, limits on live calls and behavior when funds run out |

## Design questions that follow

### Play and feedback

The original outline suggests 15 words, a banned-word list, three tries and ten cases split evenly between allowed and banned. What does each constraint add to play? If the judge reveals every mistake, a player can try “Allow everything” and “Ban everything” to expose both halves of the puzzle before the last try. Decide whether discovery that way is part of the game.

### Reading a rule

Consider *Only students with reservations may sit.* The case describes a student sitting and says nothing about a reservation. We need a consistent reading for missing facts, especially when players invent systems the puzzle author never mentioned. Work through examples before choosing how to instruct a judge.

### Evidence and fairness

Keep the [target, verdict and reference verdict](../GLOSSARY.md) distinct. Compare the judge's verdicts with the puzzle's targets to score a rule. Compare the same verdicts with human readings to measure judge reliability. The [library example](library-example.md) shows the difference.

Saving a judgment can make a repeated rule receive the same result. Testing whether the judge independently gives that result requires fresh readings. No live judge results, costs or timing measurements are available yet.

### Delivery

Once the play and evidence requirements are clear, settle what stays private, what a shared link reveals, what is saved, where scoring runs and what happens during a failure. Then choose the smallest architecture that supports the agreed experience and write acceptance examples for the first playable build.
