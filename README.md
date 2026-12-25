# Airtight

Write one rule. See where it breaks.

Suppose a library wants to stop people from saving seats. You write *Each student may sit in only one chair.* A student sits in one chair and leaves a backpack on the next. The rule says where the student can sit. Does it say anything about the bag?

Airtight is a daily puzzle game about finding gaps like that one. You have three tries to write a rule in 15 words or fewer, avoiding the day's banned words. Each try faces the same ten hidden cases. Your best score counts.

Play without an account. This browser remembers your progress. While you can still revise, you see up to two examples with reasons. One shows what slipped through and the other shows what your rule blocked by mistake.

Score 10/10, use all three tries or give up after at least one scored try. Once you finish, see how your best rule handled all ten cases and choose whether to reveal a winning example.

Share your scores with friends and, if you choose, let them see one of your best rules after they finish. Everyone gets a new game at midnight Pacific time. All previous result links expire then.

The AI reads a player's rule the way a stranger would. Part of the project is finding out when that reading deserves the player's trust.

## Design notes

- [What we have decided and what depends on it](docs/design.md)
- [First build, public pilot and spending limits](docs/first-build.md)
- [Examples of scoring, feedback, sharing and the demo](docs/play-examples.md)
- [How to test the judge with fresh readings](docs/judge-checks.md)
- [The words we use for a puzzle and its judgments](GLOSSARY.md)
- [Why a new loophole cannot take away a win](docs/adr/0001-sealed-cases.md)
- [Why a missing fact cannot prove a violation](docs/adr/0002-missing-facts.md)
- [What the judge sees and how points are awarded](docs/adr/0003-separate-judging-and-scoring.md)
- [Why friends get the same judgment and how to test its reliability](docs/adr/0004-reuse-live-judgments.md)
- [Why a shared rule stays out of the judge's test set](docs/adr/0005-sharing-and-review.md)
- [Why the game and judge tests use the same TypeScript code](docs/adr/0006-shared-judge.md)
- [Why a 4/10 rule can be judged perfectly](docs/library-example.md)

The project is in design. There is no app to run yet.
