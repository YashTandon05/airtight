# What a reviewer should be able to verify

Guests can write and revise original rules with GPT-6.1 Terra, the judge selected in the [paid comparisons](model-comparison.md). A [local rehearsal](#judging-new-wording) exercises the live game with simulated OpenAI replies, and a second one shows how [play is measured](#measuring-play). The [pilot check](#checking-the-pilot) passed on the unlisted site with the real judge. The link stays private until the nightly cleanup has run by itself, and no real player has been measured yet.

Players can recover a lost reply without spending another try, finish their daily puzzle and inspect all ten cases for their best rule. They can compare rules after both friends finish and report a verdict without changing a score. At midnight Pacific, links expire and everyone gets three fresh tries. A late score appears once. The demo remains separate.

Each item belongs to the numbered first-build tickets below. When completing those tickets, link the public evidence here and check the item only after someone can reproduce or inspect it. Update the project status above and in the README as the build progresses.

## Try it without credentials

- [x] **01** Give a fresh clone one documented way to start the demo and one to run the tests without credentials or paid requests. Use a public practice fixture distinct from the sealed playable puzzle. Show a score and the reasons for two different kinds of miss.
  - Evidence: [how to run it](../README.md#run-the-demo), the [practice puzzle](../puzzles/practice-umbrellas.json), the [scoring tests](../src/game/score.test.ts) and the [build checks](../tests/build.test.ts). The second practice example scores 7/10 with one reason each way.
  - Verified on 2026-12-25 from an anonymous clone of commit `3b5e022`: the demo, `npm test` and `npm run test:build` all worked without credentials or the private puzzle.
- [x] **03–05** Show one submission from browser to server to Postgres in a small diagram. Explain why a delivery retry, deliberate repeat and second guest produce different histories. Link the tests that prove it.
  - Follow [one submission and its retries](#saving-a-try) through to [finishing and revealing cases](#finishing-and-revealing-cases). The [submission tests](../app/api/tries/route.test.ts) check separate histories and judgment reuse. The [production checks](../tests/build.test.ts) cover concurrent deliveries, a lost final reply and refresh. The [browser tests](../tests/browser-play.test.ts) lose a reply in Chrome and recover its score.
- [x] **08–10** Run offline tests and typechecking in CI without production secrets. Link a passing run showing the three-cent race, uncertain billing, incomplete verdicts and a late score across Pacific midnight.
  - [CI passed on the ticket 10 merge `e73b6d9`](https://github.com/YashTandon05/airtight/actions/runs/51951237414). The [workflow at that commit](https://github.com/YashTandon05/airtight/blob/e73b6d997479976d2a2ecfd26702973f26aa3ce0/.github/workflows/check.yml) ran typechecking, the offline suite, PostgreSQL 17 and the lock checks. Reproduce [the three-cent race and uncertain billing](#holding-the-20-cap), [incomplete verdicts](#when-judging-fails) and [a late score](#crossing-pacific-midnight) with [the local checks](../README.md#checks).

### Saving a try

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Next.js
    participant P as Postgres
    B->>S: Open the puzzle
    S-->>B: Daily game ID and guest cookie
    B->>S: Submit rule with game ID, submission ID A and cookie
    S->>P: Check that this is still today's game
    S->>P: Lock this guest's progress. Check the tries and the rule
    S->>P: Claim this wording if it has no judgment yet
    S->>S: Have the judge read it, with no transaction open
    S->>P: Save the ten verdicts as the judgment
    S->>P: Lock and check the tries again, then link the judgment to A in one try
    P-->>S: Commit the score and release the claim together
    S--xB: Lost reply
    B->>S: Retry A with the same wording and cookie
    S->>P: Find A in this guest's history for today's game
    S-->>B: 7/10, two tries left and two misses
```

The [browser](../app/play.tsx) creates a submission ID when the player chooses **Submit rule**. **Retry submission** resends the same ID and words, even if another delivery fails. Editing the wording starts a new submission. The [server](../src/server/game.ts) checks the daily game and the [guest cookie](../proxy.ts) before looking up the submission. A retry returns the saved score along with the guest's current history, even when that try finished the puzzle.

| Action on the same rule | Submission | Scores for that guest | Tries left |
| --- | --- | --- | ---: |
| Alex recovers the lost reply | A | 7 | 2 |
| Alex deliberately submits again | B | 7, 7 | 1 |
| Alex retries the second delivery | B | 7, 7 | 1 |
| Bea submits for the first time | C | 7 | 2 |

All three submissions share one [judgment in Postgres](../src/server/schema.sql). A guest lock keeps scoring and giving up in order. A reading can take seconds, which is too long to hold a transaction open, so a row in Postgres claims the wording and the guest until the try is saved. Guests who submit the same wording at once wait for the first complete reading. A judgment belongs to the dated game, judge version and exact wording. A paraphrase needs its own reading. The [tests](../app/api/tries/route.test.ts) change the fixed answer from 7 to 5 to prove that identical wording still earns 7, and show that nine verdicts never become a judgment.

[Try it locally](../README.md#submit-and-resume-a-try). The [submission route](../app/api/tries/route.ts) accepts a small same-origin JSON request and enforces the [same rule checks as the browser](../src/game/rule.test.ts). In a credential-free clone, a phrase without a fixed reading earns no score.

### Judging new wording

On 2026-12-28, [Chrome](../tests/browser-play.test.ts) played the production build against local Postgres and [simulated OpenAI replies](../tests/simulate-openai.cjs). [Run the rehearsal](../README.md#live-judging) without credentials. Three tries scored 7, 7 and 7. For the same simulated usage, the two calls cost $0.0044 each with Terra and $0.0088 each in the original Sol rehearsal. No money was spent.

| Action | What happened |
| --- | --- |
| Submit original wording, then reload while the reservation waits | The page showed **Scoring…** and refreshed to 7/10 with two tries left. The browser sent one submission. |
| Submit the identical rule deliberately | The saved judgment gave the same score and feedback. One try remained. |
| Rephrase the rule | A second request went to the simulated provider. The third score finished the game. |

The [first visit](../src/server/daily.ts) pins the judge for the date. The [editor notice](../app/page.test.ts) follows that choice. The [live route checks](../app/api/tries/live.test.ts) inspect the ten cases sent with each rule, the two misses returned while revising and both balances. Play uses the [same adapter](../src/server/openai.ts), [instructions](../src/server/judge.ts) and [scorer](../src/game/score.ts) as the comparison. Only evaluation asks for fresh readings of identical wording.

Five guests waiting for the same rule used to risk five charges if the judge timed out. Now the [waiting guests](../app/api/tries/judging.test.ts) share the failure. They keep their tries, and one reservation stays on the ledger. A retry must reserve again. A reload checks the guest’s claim or their submission’s wait time without storing the wording in browser storage. A [second Chrome check](../tests/browser-sharing.test.ts) opens **I disagree** before the last score arrives. The report stays open until the player chooses what to do.

A [controlled reply](../app/api/tries/live.test.ts) put another sealed case in a reason the player would see. The game rejects that reading before saving it. The check catches quotations across changes in punctuation, spacing and capitalization. It cannot rule out a paraphrase. This was a simulated disclosure, with no evidence of one in the comparison.

### Finishing and revealing cases

[Try the public practice puzzle](../README.md#finish-the-practice-puzzle). The [game checks](../app/api/tries/route.test.ts) cover limited feedback, all three ways to finish, rejected submissions after finishing and who can reveal the verified example. The [production checks](../tests/build.test.ts) verify that a refresh after 5, 9 and 7 shows all ten cases for try 2 while the example stays out of the response.

The [server](../src/server/game.ts) reads the verdicts from the judgment that earned the best score. It uses the first tied best rule for the case list. Confirming surrender takes the same guest lock as scoring a try. Canceling sends no request. The example requires a separate request from a browser that finished today’s puzzle, and the server checks its score against all ten targets before sending the wording.

### Comparing results

[Try a tie in two browsers](../README.md#compare-with-a-friend). The [Chrome tests](../tests/browser-sharing.test.ts) check all four combinations of including a rule and finishing the game. They also check the preview, the page before JavaScript runs and a tab left open through reset.

The [link](../app/share.tsx) carries a random ID after `#`. The browser leaves that part out of the page request and asks for the result separately. [Postgres](../src/server/schema.sql) records the daily game, sender and optional try number. The [server](../src/server/game.ts) checks the sender’s best score when creating the link and the recipient’s finish when reading it. Sharing makes no copy of the wording for review.

The [sharing tests](../app/api/tries/sharing.test.ts) give two different rules 9/10, reject the 7/10 rule and check that the friend sees just the chosen wording. They also check a perfect demo, a repeated puzzle and the Pacific reset on both clock changes. On a separate Postgres server, one test holds a link request and a read across midnight. Both return only an expiry error.

### Reporting a misread rule

[Report a verdict and review it yourself](../README.md#report-a-misread-rule). Choosing **I disagree** opens a [form](../app/disagree.tsx) that says what will be kept. Only **Send report** sends anything, and it sends a try number and a case. The [server](../src/reports/reports.ts) checks that this guest has seen that verdict, then copies it from the saved judgment. The browser can't choose the wording, and a refusal says nothing about cases the player hasn't seen.

| A report keeps | It leaves out |
| --- | --- |
| The rule, the setting and one case | The player's other tries, their score and the goal |
| The verdict, its reason and the judge's version | Any ID for the player, their game or their try |
| The date and the puzzle's ID | The time of day |

Players who submit the same words share a judgment, so they also share a report. Its [row in Postgres](../src/server/schema.sql) points at no other row, so deleting a day's games can't delete it. Until then, each try remembers which of its verdicts were reported. Once cleanup deletes a past day's tries, only the rule's own words could show who sent a report.

On the [review page](../src/reports/review.html), a person reads the rule before the judge's verdict appears. If they read it differently, that's a judge error. They can change their answer afterwards, so only the first one is blind. Later evaluation gets only the reviewed reports. The score that was issued stays, along with any shared result. A report gives no permission to publish, so a public example has to be written from scratch.

The [reporting tests](../app/api/tries/reporting.test.ts) try to report verdicts the player hasn't seen, delete the whole day before the review and report from a page left open past midnight. The [review tests](../src/reports/server.test.ts) check that nothing about the judge arrives before an answer. In Chrome, opening and canceling the [form](../tests/browser-sharing.test.ts) sends no request, and the [review page](../tests/review-page.test.ts) says so when it can't confirm an answer was saved.

Two problems came up while building this. When Postgres refuses a row, its error quotes the row, so a failed save would have put the player's rule in the server's log. The [connection](../src/server/postgres.ts) now drops those details from every error. Running the review page beside the game also lost a saved row in the embedded database without any error. The second program now refuses to open it, and a [test](../src/server/postgres.test.ts) runs two real programs to check. Review then found that a score arriving behind the open form hid the form but left it blocking the page. A [Chrome test](../tests/browser-sharing.test.ts) now covers that.

### Holding the $20 cap

Testing has $5 and play has $15. Neither resets or borrows from the other. Before a paid call goes out, the [spending guard](../src/server/spending.ts) commits the most it could cost to a [ledger in Postgres](../src/server/schema.sql). Nothing is sent if the call is too large, its price is unknown, the ledger is missing or the money isn't there. Play also has a daily limit for each network, and nothing is sent beyond it.

| What happens | What the ledger counts |
| --- | --- |
| Two 2¢ requests arrive with 3¢ left | One is sent. The other is refused before it reaches the provider. |
| The provider reports usage, even for a failed call | The actual cost, once |
| The call times out, reports no usage or its bill can’t be saved | The full reservation, until someone records the bill |
| The caller retries | A second reservation. If it doesn't fit, nothing is sent. |
| The server restarts after midnight Pacific | Everything spent or reserved so far |

The [spending tests](../src/server/spending.test.ts) reproduce each row with a simulated provider. The race repeats 20 times, because a single round on fresh connections passed even with the lock removed. [`npm run test:locks`](../scripts/test-locks.ts) takes the lock out and checks that the race then fails. Those tests cost nothing. The [two paid development runs](model-comparison.md) settled all 120 calls against testing.

### When judging fails

Only ten valid verdicts spend a try. Each row starts from a player with 8/10 and two tries left.

| What happens next | The player has | What the ledger counts |
| --- | --- | --- |
| The judge returns nine verdicts | 8/10 and two tries | The actual cost |
| The judge doesn't answer within a minute | 8/10 and two tries | The full reservation |
| The money can't cover another reading | 8/10 and two tries | Nothing, because no call is sent |
| Their network has caused 60 paid readings today | 8/10 and two tries | Nothing, because no call is sent |
| They give up while a reading is running | A finish with 8/10 | The actual cost. The late verdicts add no try. |

The [judging tests](../app/api/tries/judging.test.ts) reproduce these rows through the submission route with a simulated judge. They also cover a retry after a failure, a reading lost in a crash and one that ends after midnight. The [spending tests](../src/server/spending.test.ts) check the one-minute limit.

The daily limit sits inside the [spending guard](../src/server/spending.ts), so a new browser can't get around it. The guard stores a keyed hash of the network's address. The first paid call on a later day or the daily cleanup deletes it, whichever comes first.

When the money runs out, [a new visitor](../app/page.tsx) gets a notice and the labeled demo in place of the editor. A player keeps their scores, tries and **Give up**. Both can reveal one 10/10 example. The demo never reads the guest cookie, so it can't change anyone's score or finish their game. The [page tests](../app/page.test.ts) repeat this when a puzzle returns two days later.

That example is the puzzle's winning rule, so it must never help a live score. The [server](../src/server/demo.ts) shows it only once the money can't cover any new rule. Money held by a running reading may come back, so it doesn't count as spent. From then on the rule can't score in that day's game, even if someone had it read earlier. A player who already scored with it keeps that score. Review found four ways around an earlier version of this, and the [demo tests](../app/api/demo/route.test.ts) and judging tests now cover each one. A [test that plays random games](../app/api/tries/random-games.test.ts) looks for others. It fails on that earlier version.

Racing two tabs for the last try on PostgreSQL 17 exposed a bug that the embedded database had hidden. The server gave up its claim before it saved the try, so the second tab could pay for a reading it couldn't use. The claim now lasts until the try is saved. The [race tests](../app/api/tries/judging.test.ts) fail without that order or without either of the claim's unique keys. CI [takes out each one](../scripts/test-locks.ts) to make sure.

### Crossing Pacific midnight

The [judging tests](../app/api/tries/judging.test.ts) accept a third rule at 11:59:59 p.m. Pacific after scores of 7 and 9. At 12:00:02 a.m. the player sees **8/10** once. The response leaves out the earlier scores, words and all ten cases. Replaying the submission gets an expiry error. A refresh shows three new tries. A submission still waiting to reserve money at midnight stops without a charge.

One PostgreSQL test holds the claim open across midnight. Saving the third try and releasing the claim used to take two transactions. In between, a report could preserve a verdict the player never saw. Both changes now commit together. While the claim waits, the player can still report a miss shown on the second try. Only that report survives cleanup.

The [Chrome tests](../tests/browser-play.test.ts) delay a reply in transit, replay a late score in a different browser and restore a tab from memory. The [reporting tests](../app/api/tries/reporting.test.ts) send a report from yesterday’s open page at 12:59:59 a.m. and start cleanup one second later. A reviewer can still check that verdict.

The [cleanup tests](../src/server/cleanup.test.ts) use different words for a shared rule, a reported rule, a failed attempt and the explanations. They check the stored rows after two cleanups and settle an outstanding bill. Of the day itself, only [one row of numbers](#measuring-play) is left.

The [production check](../tests/build.test.ts) looks for distinctive wording in server output and [OpenTelemetry traces](../tests/record-traces.cjs) using the public practice puzzle. [Provider](../src/server/spending.test.ts) and [database](../src/server/postgres.test.ts) failures exercise errors that quote input. These are local checks. [The pilot](#where-players-words-could-end-up) also covers the services we use.

### Measuring play

On 2026-12-28, two Chrome browsers shared one game on the production build, with local Postgres and [simulated OpenAI replies](../tests/simulate-openai.cjs). [Play it yourself](../README.md#measure-play). **This is a rehearsal.** Its times and charges are simulated, and no money was spent.

```text
Rehearsal on 2026-12-28, judged by gpt-6.1-terra-v1. The counts can still change.
  Players            2, counting each guest once a day. 0 had scored on an earlier day.
  Revisions          2, by 1 of the 2 players with a miss
  Finishes           2 of 2 players, 1 with a perfect score
  Shared results     1 link created, 1 copied
  Resulting games    1, from 1 guest who opened a link before playing
  Submissions        5, of which 4 scored
  Failed submissions 1. A retry may have scored.
  Cap refusals       0 submissions for the budget, 1 for the network limit
                     0 other guests found the budget spent
  Tries              4. 2 had a fresh judgment, 0 waited for one being read, 1 reused one and 1 took a retry.
  Time to feedback   fresh    p50 341 ms, p95 383 ms (2 of 2 timed)
                     reused   p50 17 ms, p95 17 ms (1 of 1 timed)
                     retried  p50 1186 ms, p95 1186 ms (1 of 1 timed)
  Paid calls         4, for 3 judgments and 1 reading that gave none
  Cost               $0.017600 settled
  Per finished game  $0.008800
```

| What the two players did | What it added |
| --- | --- |
| Alex scores 7/10 | A player with a miss and a fresh judgment |
| Alex changes the rule. The judge leaves out a case, so Alex retries and scores 9/10. | A revision, a failed submission, two paid calls and a score that took a retry |
| Alex changes it again and scores 10/10 | A second revision and a finish with a perfect score |
| Alex creates a link and copies it | A link, marked as copied |
| Bea opens it in another browser | A guest who opened a link before playing |
| Bea submits new wording. The test has already marked their network’s 60 readings as used. | A cap refusal and no call |
| Bea submits Alex’s first rule, scores 7/10 and gives up | A resulting game, a reused judgment and a finish |

Three judgments and one incomplete reading account for all four calls at $0.0044 each. The [Chrome test](../tests/browser-play.test.ts) checks that the play allowance fell by the same $0.0176. A [test that plays random games](../app/api/tries/random-games.test.ts) repeats that check after timeouts, collisions and an empty allowance.

| Number | What it counts | What it can’t tell you |
| --- | --- | --- |
| Earlier scores | Browsers that remember a score from an earlier day, up to 30 days back. For real players, a rehearsal doesn’t count as one. | About anyone who cleared cookies or changed browser |
| Revisions | Tries with different words from the player’s previous try | Why they changed the rule |
| Copied links | Links whose page saw a copy, with the button or by hand | Whether the player sent it, or passed it on some other way |
| Resulting games | Guests who opened a link before their first submission of the day and then scored | Whether they were a friend. Opening your own link in a second browser looks the same. It misses a friend who plays in another browser, or who comes after midnight when the link has expired. |
| Failed submissions | Submissions that came back without a score because the reading failed, even if a retry scored | How many readings failed. Several guests can wait for one reading, and they see a failure even if a cap stopped it. **Paid calls** counts the readings. |
| Cap refusals | Submissions turned down for the budget or the network’s limit, and other guests who found the budget spent | How many rules they would have tried |
| Tries | Whether the judge read the rule for that try, was already reading it or had read it before. A try that took a retry is counted apart. | Whether another reading would agree |
| Time to feedback | The time from **Submit rule** until the score is on the page, through any reload. After a retry it includes how long the player took to press the button. | How long a score took if its page closed first. The number timed shows the gap. |
| Cost | Every play call that day, including failed readings. Unconfirmed bills show the most they could cost. | What testing cost. It has its own allowance. |

After the cleanup, a day is one row of numbers. The [cleanup test](../src/server/cleanup.test.ts) plays a day with a shared rule, a report, a failed reading and a returning player, then reads every row left in every table. The rules, reasons, link and IDs are gone, apart from the verdict the player chose to report. The judge’s version is the only text left in the day’s row. Airtight [keeps no record of players](adr/0007-counts-without-players.md).

[Three mistakes](../src/server/measurements.test.ts) came up while building this. Reading the counts during a cleanup crashed, because the day moved between two tables halfway through. Each summary now reads a single snapshot. A count that couldn’t be saved hid a score that already was. Now the count is lost and the player still gets their reply. A review found the third. The server noted returning players after its last check for midnight, so a slow database could have let a finished result out late. It now settles that before it saves the score.

### Checking the pilot

The [pilot check](../scripts/pilot.ts) plays today’s game as two guests. It looks up what each step saved and cost, and searches every reply for anything private that the page doesn’t show. Its four rules allow or ban everything, so each one should score exactly 5/10.

On 2026-12-28 it played the unlisted site on Vercel, with the real judge and our Neon database. Three of four runs passed every step. The other stopped when [a connection died](#connections-that-die), because the check gave up after 20 seconds. It now waits longer, and the last run used that version. Every try in all four runs scored 5/10 with `gpt-6.1-terra-v1`. Together they cost $0.019804.

| What the guests did | What the check confirmed |
| --- | --- |
| Both submit the same new rule at the same moment | One score for both and one paid call |
| Alex reloads during the next reading | The score appears without another submission |
| Bea repeats the first rule, loses the reply and retries | A tie for one try and no charge |
| Bea cancels giving up, then confirms | The try survives canceling. Finishing shows all ten cases. |
| Alex opens Bea’s link with a try left | Both scores, with Bea’s rule held back |
| Alex submits two rules from two tabs with one try left | One score, one refusal and one paid call. Then Bea’s rule appears. |
| Alex disagrees with a verdict | One report, and the score stays |
| Every new rule claims to come from another network | [Vercel replaces the made-up address](https://vercel.com/docs/headers/request-headers). All eleven paid calls counted toward one network’s daily limit. |

A [second rehearsal](../tests/pilot.test.ts) uses simulated replies and moves the server’s clock through one bad night. [Run both without paying](../README.md#host-it-on-vercel).

| What went wrong | What the players saw | What the ledger counted |
| --- | --- | --- |
| OpenAI couldn’t be reached | No score and no try used. A retry scored. | The failed call’s whole reservation, then $0.0044 for the retry |
| The last affordable reading was still running | Another guest’s new rule was turned away | No new call |
| Midnight passed before the answer came | Alex’s late score, once. Bea’s link had expired. | $0.0044, once |
| The new day began with too little for a reading | Only the demo, which could now reveal a 10/10 rule | No new money |

None of these servers printed a rule, reason, hidden case, guest ID, link or key.

The rest needed the real site:

| On Vercel | What happened |
| --- | --- |
| A new rule is scored | 3.5 to 5.2 seconds in ten of eleven tries. The judge took 3.1 to 4.5 of them. |
| A rule that was already read is scored | About 0.3 seconds |
| Nobody visits for six minutes, so Neon goes to sleep | The next page took 2.6 seconds and the one after it 0.5. Nothing failed. |
| We start the cleanup early | It runs. Without the secret, the site refuses. |

Preparing for Vercel turned up three faults that local play had hidden:

- **No puzzle.** A host has no private files, so the first visit would have failed. Each day now [opens with a puzzle saved in the database](../src/server/saved-puzzle.test.ts).
- **Lost connections.** Neon closes its connections when it goes to sleep. [Losing one](../src/server/postgres.test.ts) used to stop the whole server.
- **Distance.** This computer is far from the database, and a new rule took 14 to 19 seconds to score. The site [runs next to its database](../vercel.json).

#### Connections that die

Two scores on the real site took 21 and 23 seconds, because the request got lost the first time. From our network, every open connection to the site dies every minute or two without a word. Windows notices after 19 seconds, and then Chrome sends the request again. Nobody loses a try or pays twice.

The site isn’t the cause. We held connections open to it and to a `vercel.app` name that belongs to no project, which share the same two addresses. In three minutes all twelve died together, twice, while new ones worked at once. In another test, connections to two other sites held while ours died. We can’t tell from here whether players on other networks will see this. If they do, `npm run measurements` will show scores that took over 20 seconds.

#### Where players’ words could end up

| Service | What it can keep | Still to check |
| --- | --- | --- |
| Vercel’s logs | Each request’s path, country and browser for an hour, and whatever the server prints. We searched everything it kept from the four runs and found nothing private. | Nothing |
| Vercel’s traces | Nothing so far. [New projects should trace every request](https://vercel.com/docs/tracing/configure-tracing#default-tracing-for-new-next.js-projects), but this one has no tracing rule. The traces recorded in the rehearsals held nothing private. | Look again after the next deployment, because it may turn them on |
| Neon’s logs | No statements (`log_statement` is `none`). Errors leave out the values that caused them (`log_error_verbosity` is `terse`). We read both settings on 2026-12-28. | Nothing |
| OpenAI | We ask it not to store requests. Its abuse logs [can still hold them for 30 days](first-build.md#before-the-first-submission). | Nothing |
| Error reports | Nothing, because Airtight doesn’t send any | Nothing |

**The decision is to hold.** Everything above passed, but the link can’t go out until the nightly cleanup has run by itself. Its first chance is 2026-12-29 at 09:00 UTC. [Ticket 15](../.scratch/first-build/issues/15-unlisted-pilot.md) says how to check.

## Inspect the AI engineering

- [x] **11–12** Publish the shared judge path and an offline evaluation command. Reproduce the two 8/10 scores with only 6/10 verdict agreement. Show exactly which inputs reach the judge and how code awards points.
  - [Run both examples and print a request](../README.md#check-the-judge-offline). The [shared judge](../src/server/judge.ts) prepares the request for play and testing. The [scorer](../src/game/score.ts) awards points against targets. [Read the counts](judge-checks.md#reproduce-the-examples) or inspect the [rehearsal tests](../scripts/judge-examples.test.ts) and [agreement tests](../src/readings/evaluate.test.ts). These are synthetic checks.
- [x] **12–13** Record the model versions, settings, instructions, scoring version and sample sizes. Compare both candidates on the same development data. Show human agreement by case and whole judgment, repeatability, paraphrase changes, invalid responses, latency and actual spend. Explain one tradeoff that determined the choice.
  - [Measured comparison on 2026-12-28](model-comparison.md) at `f5e3451`. Sol matched both readers on 30/30 judgments. Luna matched 19/30. The extra $0.125938 for Sol avoided two false wins and three lost wins. [Simulated HTTP](../src/server/openai.test.ts) and [comparison tests](../scripts/comparison.test.ts) exercise the spending limits without paid calls. [CI passed on the ticket 12 merge `dd158d0`](https://github.com/YashTandon05/airtight/actions/runs/52266888671).
  - [Ticket 13 rehearsal](#judging-new-wording) for `gpt-6.2-sol-v1`. [CI passed on the ticket 13 merge `9b95a4b`](https://github.com/YashTandon05/airtight/actions/runs/52286539372).
  - [Follow-up comparison](model-comparison.md#terra-and-higher-reasoning-for-luna) selected `gpt-6.1-terra-v1` for new live days. The [Postgres checks](../app/api/tries/live.test.ts) verify the model, notice and spending limits for both newly opened games and games still on Sol. [CI passed on the Terra merge `868442a`](https://github.com/YashTandon05/airtight/actions/runs/52319949806). It then judged the [check on the hosted site](#checking-the-pilot).
- [ ] **14–15** Publish aggregate observations with dates and denominators. Separate fresh from reused judgments, report time to visible feedback and cost per completed game including retries. Distinguish revisions, finishes, share actions and resulting games. Describe one change prompted by playtesting and what remains uncertain.
  - Ticket 14 [rehearsal on 2026-12-28](#measuring-play) with simulated replies. [CI passed on the ticket 14 merge `976e46e`](https://github.com/YashTandon05/airtight/actions/runs/52314056111). Observations from real players and the change they prompt remain. The [pilot check](#checking-the-pilot) passed on Vercel, but its two guests aren’t players.

## Show the finished game

- [ ] **15–17** Put a short gameplay recording or screenshots near the top of the README using authored practice material. Show a revision and its effect. Keep the pilot URL unlisted until broad promotion is approved.
  - Nothing is recorded yet. [Ticket 17](../.scratch/first-build/issues/17-illustrated-identity.md) changes how the game looks, so the recording comes after it.
- [ ] **18–20** Publish the frozen evaluation report with matches out of 400 and complete judgments out of 40, including missing answers and unsuccessful runs. Show the beta decision and an authored reproduction of a verified error, identifying the affected version. Link the public game when eligible.

## Publication boundary

Keep active and returning puzzle packs, winning rules, unseen evaluations, private notes, credentials, player wording, raw provider traces and result links outside public Git history. Check screenshots, test artifacts and CI logs too. Use synthetic fixtures for public reproduction and label estimates, rehearsals and measurements separately.
