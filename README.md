# Airtight

Write one rule. See where it breaks.

Suppose a library wants to stop people from saving seats. You write *Each student may sit in only one chair.* A student sits in one chair and leaves a backpack on the next. The rule says where the student can sit. Does it say anything about the bag?

Airtight is a daily puzzle game about finding gaps like that one. You have three tries to write a rule in 15 words or fewer, avoiding the day's banned words. Each try faces the same ten hidden cases. Your best score counts.

While you can still revise, you see up to two examples with reasons. One shows what slipped through and the other shows what your rule blocked by mistake. Share your score with friends and, if you choose, let them see your rule after they finish.

The AI reads a player's rule the way a stranger would. Part of the project is finding out when that reading deserves the player's trust.

## Design notes

- [What we have decided and what depends on it](docs/design.md)
- [Examples of scoring, feedback, sharing and the demo](docs/play-examples.md)
- [The words we use for a puzzle and its judgments](GLOSSARY.md)
- [Why a new loophole cannot take away a win](docs/adr/0001-sealed-cases.md)
- [Why a missing fact cannot prove a violation](docs/adr/0002-missing-facts.md)
- [Why a 4/10 rule can be judged perfectly](docs/library-example.md)

The project is in design. There is no app to run yet.
