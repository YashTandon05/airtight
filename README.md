# Airtight

Write one rule. See where it breaks.

The office fridge is full of other people's lunches. You write *Only eat what you brought.* It protects your sandwich. It also means nobody can touch the birthday cake you brought for the team. How would you fix it in 15 words?

Airtight is a daily puzzle game about finding gaps like that one. You have three tries to write a rule in 15 words or fewer, avoiding the day's banned words. Each try faces the same ten hidden cases. Your best score counts.

Play without an account. This browser remembers your progress. While you can still revise, you see up to two examples with reasons. One shows what slipped through and the other shows what your rule blocked by mistake.

Score 10/10, use all three tries or give up after at least one scored try. Once you finish, see how your best rule handled all ten cases and choose whether to reveal a winning example.

Share your scores with friends and, if you choose, let them see one of your best rules after they finish. Everyone gets a new game at midnight Pacific time. All previous result links expire then.

The AI reads a player's rule the way a stranger would. The judge never sees the goal or the answer key. Code awards the points, and separate tests measure how well the judge agrees with human readers.

## Run the demo

You need Node 22.18 or newer. No account, key or paid request is involved.

```sh
npm install
npm run dev
```

Open http://localhost:3000 and pick an example rule. A clone shows a practice puzzle about café umbrellas. The office fridge puzzle stays private so nobody can read its cases here.

`npm test` checks scoring, puzzle authoring and the demo endpoint. `npm run test:build` builds the site and checks that no hidden case, target or winning rule reaches the page or the browser's scripts.

## Start here

- [Portfolio evidence and release checklist](docs/portfolio.md)
- [Implementation specification and release criteria](docs/first-build.md)
- [All 40 decisions from the design interviews](docs/decisions.md)
- [Examples of scoring, feedback, sharing and the demo](docs/play-examples.md)
- [How to test the judge with fresh readings](docs/judge-checks.md)
- [The words we use for a puzzle and its judgments](GLOSSARY.md)
- [Why a 4/10 rule can be judged perfectly](docs/library-example.md)

## Architecture decisions

- [Why a new loophole cannot take away a win](docs/adr/0001-sealed-cases.md)
- [Why a missing fact cannot prove a violation](docs/adr/0002-missing-facts.md)
- [What the judge sees and how points are awarded](docs/adr/0003-separate-judging-and-scoring.md)
- [Why friends get the same judgment and how to test its reliability](docs/adr/0004-reuse-live-judgments.md)
- [Why a shared rule stays out of the judge's test set](docs/adr/0005-sharing-and-review.md)
- [Why the game and judge tests use the same TypeScript code](docs/adr/0006-shared-judge.md)

The demo replays judgments written in advance. Live play and the AI judge have yet to be built.
