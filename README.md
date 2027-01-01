# Airtight

Write one rule. See where it breaks.

The office fridge is full of other people's lunches. You write *Only eat what you brought.* It protects your sandwich. It also means nobody can touch the birthday cake you brought for the team. How would you fix it in 15 words?

Airtight is a daily puzzle game about finding gaps like that one. You have three tries to write a rule in 15 words or fewer, avoiding the day's banned words. Each try faces the same ten hidden cases. Your best score counts.

In the café practice puzzle, Mia can keep an umbrella forever on the first try. Adding “Bring it back by the next evening” raises the score from **7/10 to 9/10**. The rule still stops Ana from taking a second umbrella for a friend.

<p>
  <a href="docs/images/umbrellas-first-try.png"><img width="49%" src="docs/images/umbrellas-first-try.png" alt="Try 1 scores 7/10. Mia can keep an umbrella and Ana cannot help a friend."></a>
  <a href="docs/images/umbrellas-revision.png"><img width="49%" src="docs/images/umbrellas-revision.png" alt="Try 2 scores 9/10. The deadline closes Mia’s loophole, but Ana still needs two umbrellas."></a>
</p>

Play without an account. This browser remembers your progress. While you can still revise, you see up to two examples with reasons. One shows what slipped through and the other shows what your rule blocked by mistake.

In [live play](#live-judging), OpenAI reads new wording. Leave out personal details. A clone without credentials uses fixed readings, so only exact matches score. The editor tells you which game you’re playing.

If a reply gets lost, choose **Retry submission** that day to recover it without spending another try. After a score, your rule stays in the box. **Submit rule** waits until you change it, because the same words would get the same score. Refreshing during a reading checks for the score without submitting again. A different browser starts fresh.

Puzzles take turns, one a day. Each day’s game has a number and a date, starting with #1 on January 1, 2027. Everyone gets three fresh tries at midnight Pacific time. Yesterday’s links expire then, even when a puzzle comes back. If a score arrives late, you’ll see just that score once. Choose **Play today’s puzzle** to start the new game.

Finish with a perfect score, use all three tries or confirm giving up after a score. You’ll see how your best rule did on every case. A separate button reveals a verified 10/10 rule. Share your scores with a friend and optionally include a best rule for them to read after they finish. If a rule was misread, choose **I disagree** to have a person check it. Your score stays the same.

## Run the demo

You need Node 22.18 or newer. No account, key or paid request is involved.

```sh
npm install
npm run dev
```

Open http://localhost:3000. A public clone shows the practice puzzle about café umbrellas. The puzzles that take turns online stay private. Pick any rule under **Demo** to see its score without spending a try.

To practice in a checkout that also has a private puzzle, start a separate session with `AIRTIGHT_PUZZLE_FILE=puzzles/practice-umbrellas.json`, `AIRTIGHT_PGDATA=memory://` and no `DATABASE_URL`. This keeps practice separate from the puzzle already saved for today.

## Submit and resume a try

Each new day starts with an illustrated story. Choose **Write a rule** to see all the banned words and the editor. After a score, reopening the game takes you straight to your progress.

1. In **Your rule**, type `Borrow one umbrella.` on the practice puzzle. The editor highlights the banned word and counts three words.
2. Choose the second rule under **Load an example**, then **Submit rule**. It scores 7/10. Read one reason for each kind of miss.
3. Refresh. Two tries remain. A private window with separate cookies starts with three. Changing the example to unrecognized wording earns no score and costs no try.
4. Submit the third example in the original window, then the second again. Your scores are 7, 9 and 7, and the game finishes at 9/10. The second example in the private window earns 7 with two tries left.

## Finish the practice puzzle

Start with a fresh browser profile for each path. Use **Load an example** and **Submit rule** for each try.

- Submit the first, third and second examples in that order. The scores are 5, 9 and 7. The game finishes at 9/10 and shows all ten cases for try 2.
- Submit the fifth example for 6/10. Choose **Give up** and then **Cancel**. You still have two tries. Submit the sixth example for 8/10, choose **Give up** again and select **Finish now**. Refresh to see the same 8/10 result.

Choose **Reveal a verified 10/10 rule** to see one way to match all ten targets. Try that wording in a fresh profile to finish on the first try.

## Compare with a friend

1. In a fresh profile, submit the second practice example, then the third example twice. Both 9/10 tries are marked **Best**.
2. Under **Compare with a friend**, choose **Create link** to share just the scores. **Copy message** takes everything in the box: the number and date, a row of squares for each score and the link. Then choose **Include rule from try 3** and create a second link. Each link keeps its own choice.
3. Open the link at the end of either message in a private window. You’ll see 7, 9 and 9 in order. In that window, submit a rule and confirm **Give up**. Only the second link shows the rule. Both links expire at midnight Pacific time.

The practice puzzle has one 9/10 example. The [sharing tests](app/api/tries/sharing.test.ts) use a simulated judge to give two different rules 9/10 and check which one the friend sees.

## Report a misread rule

These steps stop the game, which loses anything saved with `AIRTIGHT_PGDATA=memory://`. If you practice that way, use an empty folder outside the repository in its place, for both the game and the review.

1. In a fresh profile, submit the second practice example. It lets Mia keep an umbrella for good. Under that case, choose **I disagree**. Read what a report keeps, then choose **Cancel**. Nothing is sent.
2. Choose **I disagree** again and then **Send report**. The button changes to **Reported**. You still have 7/10 and two tries.
3. Stop the game and run `npm run review`. Open the address it prints. The page shows the rule and the case, and hides what the judge said.
4. Choose **Allowed**, which is how the rule reads. The judge agrees, so this isn't an error. Choose **Banned** to see how a judge error looks.
5. Stop the review, start the game and refresh. The score is still 7/10.

The review page runs only on your computer. It uses the same database as `npm run dev`, or the live one if you have [`.env.live`](#live-judging). **Clear answer** returns a report to the ones still to review. **Delete** removes it for good.

## Check the judge offline

Two readings earn **8/10** but agree on only **6/10** verdicts. A different rule earns **4/10** with all ten verdicts matching the reference reading. Reproduce both examples after installing dependencies.

```sh
npm run check:judge
npm run check:judge -- --request
```

The second command also prints one request as the simulated provider sees it. Look for the rule that tries to tell the judge how to answer. The [report](docs/judge-checks.md#reproduce-the-examples) shows what happens when a paraphrase changes a verdict and when one verdict is missing.

All examples are synthetic. The command uses an in-memory ledger, ignores the configured database and needs no key or private files. It costs $0.

## Compare the two judges

In any clone, exercise the OpenAI request, spending guard and full 60-call comparison with simulated HTTP. This costs $0.

```sh
npm test -- src/server/openai.test.ts scripts/comparison.test.ts
```

We chose GPT-6.1 Terra with low reasoning for the pilot. In [two development comparisons](docs/model-comparison.md), Terra and GPT-6.2 Sol each matched both readers on all 30 judgments. Terra cost 54.7% less. GPT-6 Luna awarded two false wins at each reasoning effort we tried.

With the private development data, `npm run compare:judges` prints the original Luna and Sol plan, including the cost bound for 40 later judgments. It makes no calls. We checked the second reader against saved judgments offline.

## Live judging

To try the live path **without paying**, run these checks with PostgreSQL and Chrome installed. They need no private puzzle, and use a disposable database and simulated OpenAI replies. The [Chrome test](tests/browser-play.test.ts) reloads during a reading, tries a paraphrase and then submits the first rule again.

```sh
npm run test:postgres -- app/api/tries/live.test.ts app/api/tries/judging.test.ts app/page.test.ts
npm run build
npm run test:postgres -- --config vitest.build.config.ts tests/browser-play.test.ts
```

**Configuring both server variables enables paid play.** Set `DATABASE_URL` to the same Postgres database used for the [comparison](docs/model-comparison.md) and `OPENAI_API_KEY` on the server only. Keep the existing [ledger](#the-20-cap). Check the [model and prices](docs/model-comparison.md#what-the-run-can-cost) before enabling calls. Run `npm run apply:schema` before starting a version that changed [the schema](src/server/schema.sql).

On your computer, keep both variables in `.env.live` in the main checkout. The commands for reviewing reports, reading measurements, updating the schema, saving puzzles, comparing judges and [checking the hosted site](#host-it-on-vercel) read them there. Next.js reads `.env.local` by itself, so in that file they would make `npm run dev` open the live game and pay for each new rule.

The first visit of each Pacific day chooses `gpt-6.1-terra-v1` when both variables are present, otherwise `fixed-v1`. A day already opened with `gpt-6.2-sol-v1` keeps Sol and its prices through Pacific midnight. The model switch needs no database changes. Adding a key partway through a fixed game leaves that game fixed. Losing the key during a live game makes new readings unavailable. The demo and saved scores still work.

Every new rule uses one request for ten cases. Identical wording reuses the first valid judgment that day. A player who sends an **I disagree** report agrees to keep that example for review. [OpenAI’s data policy](https://developers.openai.com/api/docs/guides/your-data) describes how the provider handles requests.

## Measure play

`npm run measurements` prints what players did, how long their scores took to appear and what it cost. It changes nothing. It reads the same database as `npm run dev`, or the live one if you have [`.env.live`](#live-judging). Stop a local game first. [See a rehearsal and what each number means](docs/evidence.md#measuring-play).

To play that rehearsal **without paying**, use PostgreSQL and Chrome. Two browsers share one game with simulated OpenAI replies, and the test prints the summary. Without the last flag, Vitest hides it from coding agents.

```sh
npm run build
npm run test:postgres -- --config vitest.build.config.ts tests/browser-play.test.ts -t "measurements follow" --reporter=default
```

**Every day is a rehearsal until you say otherwise.** Set `AIRTIGHT_REAL_PLAYERS=1` on the server when real players get the link. It has to be running before anyone submits a rule that Pacific day, because a day keeps its label after that. On Vercel, deploy again after setting it. [A running site keeps its old settings](https://vercel.com/docs/environment-variables). The summary never adds rehearsals to days with real players.

Airtight keeps [counts and no record of players](docs/adr/0007-counts-without-players.md). To notice someone coming back, their browser remembers the date of its last score for 30 days.

## Host it on Vercel

Anyone with the site’s address can play, without an account. The page asks search engines to leave it out.

1. In the main checkout, run `npm run apply:schema`.
2. Create a Vercel project with a name nobody can guess. Don’t connect it to this repository, because GitHub would show its address here.
3. Give its production environment `DATABASE_URL`, `OPENAI_API_KEY` and a random [`CRON_SECRET`](#daily-cleanup).
4. Deploy a copy without Git’s history, because a free Vercel account [only takes commits by its owner](https://vercel.com/docs/deployments/troubleshoot-project-collaboration). Delete the copy afterwards. The first command never replaces old files.

   ```sh
   git checkout-index --all --prefix=../airtight-site/
   cd ../airtight-site
   npx vercel deploy --prod --project <name>
   ```

   Vercel gets only [what the site is built from](.vercelignore). [Its settings](vercel.json) run it in Ohio, next to our database. If yours is elsewhere, change the region, because each score takes dozens of trips to the database.
5. In the main checkout, run `npm run save:puzzles`. A host has no private files, so its days open with puzzles saved in the database. This command puts the puzzles named in [`reviewed.json`](puzzles/reviewed.json) in rotation and takes any others out. If one of them isn’t ready, it changes nothing.
6. Add the address to `.env.live` as `PILOT_URL`. `npm run check:pilot` prints what a check can cost. `npm run check:pilot -- --paid` plays today’s game there as two guests in your copy of Chrome and stops at the first thing that’s wrong. It pays for three readings and refuses to play on a day with real players.

To update the site, repeat steps 1, 4 and 5 in that order.

Before you add a puzzle to `reviewed.json`, have someone play it without seeing its file and agree with its targets. Then run `npm run check:puzzles -- --paid <name>`. OpenAI reads the puzzle’s winning rule for about $0.002, and the command fails unless that rule scores 10. A fresh puzzle goes first. With none left, the one that has rested longest [comes back](docs/evidence.md#rotating-puzzles). A day that’s already open keeps its own puzzle, and a changed puzzle needs a new ID.

To rehearse the pilot check **without paying**, use PostgreSQL and Chrome. A second rehearsal plays a night when OpenAI fails, the money runs out and midnight passes before a score arrives.

```sh
npm run build
npm run test:postgres -- --config vitest.build.config.ts tests/pilot.test.ts
```

[See what both found](docs/evidence.md#checking-the-pilot).

`npm run status` shows what the live database holds: the puzzles for the coming days, any open day, the last day cleaned up, the money spent and the reports to review. It changes nothing.

To check that nobody’s words reached Vercel’s logs, save them soon after a game. A free account keeps them for an hour. `check:logs` names anything private it finds without printing it. Delete the files afterwards.

```sh
npx vercel logs runtime --environment production --since 55m --limit 10000 --json --scope <account> --project <name> > runtime.jsonl
npx vercel logs requests --environment production --since 55m --limit 10000 --json --scope <account> --project <name> > requests.jsonl
npx vercel traces search --environment production --since 55m --limit 1000 --json --scope <account> --project <name> > traces.jsonl
npm run check:logs -- runtime.jsonl requests.jsonl traces.jsonl
```

## Storage and checks

By default a single Next.js process runs embedded Postgres with PGlite in the ignored `.airtight/` directory. Two programs using it at once would lose saved rows, so the second one refuses to open it. PGlite applies [the schema](src/server/schema.sql) on startup. For a separate Postgres server, put its connection string in `DATABASE_URL` in `.env.local` and run `npm run apply:schema` before starting Next.js. Run it again when you upgrade. It applies everything or nothing and keeps what’s saved. [A test](src/server/schema.test.ts) upgrades every version `main` has had since we set up the live database. The first visit pins the puzzle and judge version for that Pacific date. See [how a try is saved](docs/evidence.md#saving-a-try).

### Daily cleanup

An open page can still send a report while its try is saved. After the first hour of the new Pacific day, the next visit [clears expired games](src/server/cleanup.ts). This removes rules, explanations, links and the record of who reported a verdict. Reports, daily totals and the spending ledger survive. [See what the tests verify](docs/evidence.md#crossing-pacific-midnight).

On Vercel, the [daily schedule](vercel.json) calls [the cleanup route](app/api/cleanup/route.ts) at 09:00 UTC so it also runs on quiet days. The route requires [Vercel’s authorization header](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs#securing-cron-jobs). The [actual start time can vary](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing#hobby-scheduling-limits). Link expiry is independent of that schedule.

### Checks

`npm run check` runs everything below, and CI runs the same command on every push. It takes about three minutes and needs Google Chrome and PostgreSQL. It already runs two suites at a time where it can. A third saves little and slows the others down. A failure doesn't stop the rest, so one run shows every problem.

- `npm run lint` finds promises that nobody waits for. When one of those fails, it can stop the whole program. It also stops scripts from reading a JSON file in a way that could print a private one.
- `npm run typecheck` checks TypeScript.
- `npm test` checks the shared rule limits, scoring, puzzle authoring, demo, submissions, finishes, sharing, reports, failed readings, spending and measurements.
- `npm run test:build` builds the site and runs it from only the files a host would get. It checks what reaches the browser and verifies a guest can resume before and after finishing. Then it plays the game, records readings and reviews reports in your copy of Chrome. The full check runs this suite with a temporary Postgres server to include the [live play](#live-judging), [measurement](#measure-play) and [pilot](#host-it-on-vercel) rehearsals.

PGlite handles one transaction at a time, so the last two test concurrent requests on PostgreSQL. They start a temporary server. To use one you already have, set `TEST_DATABASE_URL`. Each test file works in a temporary schema of its own.

- `npm run test:postgres` runs the `npm test` suite and the races that require separate connections. To run just the spending tests, use `npm run test:postgres -- spending`. The full check then repeats the suite with the tests in each file shuffled. Reproduce that order with `npm run test:postgres -- --sequence.shuffle.tests --sequence.seed=3`.
- `npm run test:locks` takes out each lock in turn and fails unless a test notices.

### The $20 cap

The paid comparison draws from $5 for testing and live judging draws from $15 for play. The [spending guard](src/server/spending.ts) reserves each attempt against the shared ledger. [Its tests](src/server/spending.test.ts) use a simulated provider, so they need no key and cost nothing. See [how the cap holds](docs/evidence.md#holding-the-20-cap).

The pilot limits new paid readings under the same Postgres lock that protects the money. A fresh browser, a failed reading or a retry cannot reset these limits.

| Scope | Limit |
| --- | --- |
| One IPv4 address or IPv6 /64 | 6 starts in a rolling minute and 12 per Pacific day |
| All players together | 8 readings in flight and 24 starts in a rolling minute |
| All play charges and outstanding reservations | $0.50 in a rolling 24 hours, within the $15 total |

Matching wording can still use a saved judgment for free. A temporary limit returns HTTP 429 without spending a try. A timeout can occupy a slot for 75 seconds. Its full reservation continues to count against the cumulative budget until the bill is known. Only the daily count resets at Pacific midnight.

Before deploying, run `npm run apply:schema` to add the recent start times. [Network identification](src/server/guest.ts) uses [Vercel's own forwarding header](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for). Other hosts and missing or malformed addresses share one limit. For a public deployment, add a [Vercel firewall rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) to rate-limit POST requests to `/api/tries` to 30 per IP per 60 seconds. That separate limit also covers free actions such as sharing.

[Rule checks](src/game/rule.ts) catch common directions to the judge before payment. Filters can miss new wording. The [OpenAI request](src/server/openai.ts) keeps the rule in the input data and gives the model no tools. The model sees no targets, credentials or earlier judgments. The [judge](src/server/judge.ts) checks replies before saving them. See the [simulated tests and their limits](docs/evidence.md#judging-new-wording).

Once the money can't cover another reading, a new visitor gets only the demo. A player keeps their scores and tries and can still give up. The $15 for play never refills by itself. Fixed readings spend nothing. See [what happens when judging fails](docs/evidence.md#when-judging-fails).

A new database has no ledger, and without one every paid call is refused. Before the first paid call, run `insert into ledger default values;` on the database that testing and play will share. Do this once for the whole project, because a ledger in a second database would allow another $20.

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
- [Why Airtight counts play without keeping a record of players](docs/adr/0007-counts-without-players.md)
