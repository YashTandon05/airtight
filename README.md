# Airtight

Write one rule. See where it breaks.

The office fridge is full of other people's lunches. You write *Only eat what you brought.* It protects your sandwich. It also means nobody can touch the birthday cake you brought for the team. How would you fix it in 15 words?

Airtight is a daily puzzle game about finding gaps like that one. You have three tries to write a rule in 15 words or fewer, avoiding the day's banned words. Each try faces the same ten hidden cases. Your best score counts.

Play without an account. This browser remembers your progress. While you can still revise, you see up to two examples with reasons. One shows what slipped through and the other shows what your rule blocked by mistake.

Local play uses fixed readings. Only an exact match can earn a score. Refresh the page to resume that day’s game. A different browser starts fresh. Everyone gets a new game at midnight Pacific time.

Surrender, the full case reveal, sharing and live AI judging are still planned.

## Run the demo

You need Node 22.18 or newer. No account, key or paid request is involved.

```sh
npm install
npm run dev
```

Open http://localhost:3000. A public clone shows the practice puzzle about café umbrellas. The office fridge puzzle stays private. Pick any rule under **Demo** to see its score without spending a try.

## Submit and resume a try

1. In **Your rule**, type `Borrow one umbrella.` on the practice puzzle. The editor highlights the banned word and counts three words.
2. Choose the second rule under **Load an example**, then **Submit rule**. It scores 7/10. Read one reason for each kind of miss.
3. Refresh. Two tries remain. A private window with separate cookies starts with three. Changing the example to unrecognized wording earns no score and costs no try.

By default a single Next.js process runs embedded Postgres with PGlite in the ignored `.airtight/` directory. For a separate Postgres server, apply [the schema](src/server/schema.sql) to an empty database, put its connection string in `DATABASE_URL` in `.env.local`, then start Next.js. The first visit pins the puzzle for that Pacific date. See [how a try is saved](docs/portfolio.md#saving-a-try).

`npm test` checks the shared rule limits, scoring, puzzle authoring, demo and submissions. `npm run typecheck` checks TypeScript. `npm run test:build` builds the site, checks what reaches the browser and verifies a guest can resume. Tests use isolated in-memory Postgres databases.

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
