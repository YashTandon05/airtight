# How each part was checked

The [portfolio checklist](portfolio.md) links here. Each section says what was tried and what it showed.

## Saving a try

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

The [browser](../app/play.tsx) creates a submission ID when the player chooses **Submit rule**. **Retry submission** resends the same ID and words, even if another delivery fails. Different wording starts a new submission. Putting the old words back before sending any others returns to the old one. The [server](../src/server/game.ts) checks the daily game and the [guest cookie](../proxy.ts) before looking up the submission. A retry returns the saved score along with the guest's current history, even when that try finished the puzzle.

| Action on the same rule | Submission | Scores for that guest | Tries left |
| --- | --- | --- | ---: |
| Alex recovers the lost reply | A | 7 | 2 |
| Alex deliberately submits again | B | 7, 7 | 1 |
| Alex retries the second delivery | B | 7, 7 | 1 |
| Bea submits for the first time | C | 7 | 2 |

Since 2027-01-01 [the page](adr/0004-reuse-live-judgments.md#one-judgment-can-count-toward-several-tries) doesn’t offer a rule that just scored until its words change. The server still accepts one.

All three submissions share one [judgment in Postgres](../src/server/schema.sql). A guest lock keeps scoring and giving up in order. A reading can take seconds, which is too long to hold a transaction open, so a row in Postgres claims the wording and the guest until the try is saved. Guests who submit the same wording at once wait for the first complete reading. A judgment belongs to the dated game, judge version and exact wording. A paraphrase needs its own reading. The [tests](../app/api/tries/route.test.ts) change the fixed answer from 7 to 5 to prove that identical wording still earns 7, and show that nine verdicts never become a judgment.

[Try it locally](running.md#submit-and-resume-a-try). The [submission route](../app/api/tries/route.ts) accepts a small same-origin JSON request and enforces the [same rule checks as the browser](../src/game/rule.test.ts). In a credential-free clone, a phrase without a fixed reading earns no score.

## Judging new wording

On 2026-12-28, [Chrome](../tests/browser-play.test.ts) played the production build against local Postgres and [simulated OpenAI replies](../tests/simulate-openai.cjs). [Run the rehearsal](running.md#live-judging) without credentials. Three tries scored 7, 7 and 7. For the same simulated usage, the two calls cost $0.0044 each with Terra and $0.0088 each in the original Sol rehearsal. No money was spent.

| Action | What happened |
| --- | --- |
| Submit original wording, then reload while the reservation waits | The page showed **Scoring…** and refreshed to 7/10 with two tries left. The browser sent one submission. |
| Submit the identical rule deliberately | The saved judgment gave the same score and feedback. One try remained. |
| Rephrase the rule | A second request went to the simulated provider. The third score finished the game. |

The test now rephrases the rule before it repeats it, because the page no longer offers a rule that just scored.

The [first visit](../src/server/daily.ts) pins the judge for the date. The [editor notice](../app/page.test.ts) follows that choice. The [live route checks](../app/api/tries/live.test.ts) inspect the ten cases sent with each rule, the two misses returned while revising and both balances. Play uses the [same adapter](../src/server/openai.ts), [instructions](../src/server/judge.ts) and [scorer](../src/game/score.ts) as the comparison. Only evaluation asks for fresh readings of identical wording.

Five guests waiting for the same rule used to risk five charges if the judge timed out. Now the [waiting guests](../app/api/tries/judging.test.ts) share the failure. They keep their tries, and one reservation stays on the ledger. A retry must reserve again. A reload checks the guest’s claim or their submission’s wait time, so finding the score doesn’t depend on anything the browser stored. The tab does keep [a rule without a score](#phones-and-browsers), so that nobody has to type it again. A [second Chrome check](../tests/browser-sharing.test.ts) opens **I disagree** before the last score arrives. The report stays open until the player chooses what to do.

In the [simulated live route](../app/api/tries/live.test.ts), direct requests for a perfect score, hidden cases or an instruction override are refused without a call. Quoted JSON inside a rule stays inside the rule. It cannot choose the model, instructions or tools. A player can still word an instruction in a way the filter misses. The model sees the situations, but never the targets. Code awards the score.

One controlled reply put another sealed case in a reason the player would see. Play and evaluation now reject the entire reading for a quotation of another case, or eight consecutive words from one that the player cannot already see in the rule, setting or current case. The check ignores punctuation, spacing and capitalization. Shorter excerpts and paraphrases can slip through. [Adapter checks](../src/server/openai.test.ts) also reject extra fields, markup, hidden controls, web links starting with HTTP or www, and explanations over 400 UTF-16 code units. A rejected answer with a known bill is still charged.

## Finishing and revealing cases

[Try the public practice puzzle](running.md#finish-the-practice-puzzle). The [game checks](../app/api/tries/route.test.ts) cover limited feedback, all three ways to finish, rejected submissions after finishing and who can reveal the verified example. The [production checks](../tests/build.test.ts) verify that a refresh after 5, 9 and 7 shows all ten cases for try 2 while the example stays out of the response.

The [server](../src/server/game.ts) reads the verdicts from the judgment that earned the best score. It uses the first tied best rule for the case list. Confirming surrender takes the same guest lock as scoring a try. Canceling sends no request. The example requires a separate request from a browser that finished today’s puzzle, and the server checks its score against all ten targets before sending the wording.

## Comparing results

[Try a tie in two browsers](running.md#compare-with-a-friend). The [Chrome tests](../tests/browser-sharing.test.ts) check all four combinations of including a rule and finishing the game. They also check the preview, the page before JavaScript runs and a tab left open through reset.

The [link](../app/share.tsx) carries a random ID after `#`. The browser leaves that part out of the page request and asks for the result separately. [Postgres](../src/server/schema.sql) records the daily game, sender and optional try number. The [server](../src/server/game.ts) checks the sender’s best score when creating the link and the recipient’s finish when reading it. Sharing makes no copy of the wording for review.

The [message](../src/game/share-message.ts) around the link opens with the same [number and date](../src/game/dateline.ts) as the page. Both come from the day saved with the game, so they can’t disagree near midnight or in another time zone. Its squares count the matches without showing which cases they were.

The [sharing tests](../app/api/tries/sharing.test.ts) give two different rules 9/10, reject the 7/10 rule and check that the friend sees just the chosen wording. They also check a perfect demo, a repeated puzzle and the Pacific reset on both clock changes. On a separate Postgres server, one test holds a link request and a read across midnight. Both return only an expiry error.

## Reporting a misread rule

[Report a verdict and review it yourself](running.md#report-a-misread-rule). Choosing **I disagree** opens a [form](../app/disagree.tsx) that says what will be kept. Only **Send report** sends anything, and it sends a try number and a case. The [server](../src/reports/reports.ts) checks that this guest has seen that verdict, then copies it from the saved judgment. The browser can't choose the wording, and a refusal says nothing about cases the player hasn't seen.

| A report keeps | It leaves out |
| --- | --- |
| The rule, the setting and one case | The player's other tries, their score and the goal |
| The verdict, its reason and the judge's version | Any ID for the player, their game or their try |
| The date and the puzzle's ID | The time of day |

Players who submit the same words share a judgment, so they also share a report. Its [row in Postgres](../src/server/schema.sql) points at no other row, so deleting a day's games can't delete it. Until then, each try remembers which of its verdicts were reported. Once cleanup deletes a past day's tries, only the rule's own words could show who sent a report.

On the [review page](../src/reports/review.html), a person reads the rule before the judge's verdict appears. If they read it differently, that's a judge error. They can change their answer afterwards, so only the first one is blind. Later evaluation gets only the reviewed reports. The score that was issued stays, along with any shared result. A report gives no permission to publish, so a public example has to be written from scratch.

The [reporting tests](../app/api/tries/reporting.test.ts) try to report verdicts the player hasn't seen, delete the whole day before the review and report from a page left open past midnight. The [review tests](../src/reports/server.test.ts) check that nothing about the judge arrives before an answer. In Chrome, opening and canceling the [form](../tests/browser-sharing.test.ts) sends no request, and the [review page](../tests/review-page.test.ts) says so when it can't confirm an answer was saved.

Two problems came up while building this. When Postgres refuses a row, its error quotes the row, so a failed save would have put the player's rule in the server's log. The [connection](../src/server/postgres.ts) now drops those details from every error. Running the review page beside the game also lost a saved row in the embedded database without any error. The second program now refuses to open it, and a [test](../src/server/postgres.test.ts) runs two real programs to check. Review then found that a score arriving behind the open form hid the form but left it blocking the page. A [Chrome test](../tests/browser-sharing.test.ts) now covers that.

## Holding the $20 cap

Testing has $5 and play has $15. Neither resets or borrows from the other. Before a paid call goes out, the [spending guard](../src/server/spending.ts) commits the most it could cost to a [ledger in Postgres](../src/server/schema.sql). Nothing is sent if the call is too large, its price is unknown, the ledger is missing or the money isn't there. Play also has a daily limit for each network, and nothing is sent beyond it.

| What happens | What the ledger counts |
| --- | --- |
| Two 2¢ requests arrive with 3¢ left | One is sent. The other is refused before it reaches the provider. |
| The provider reports usage, even for a failed call | The actual cost, once |
| The call times out, reports no usage or its bill can’t be saved | The full reservation, until someone records the bill |
| The caller retries | A second reservation. If it doesn't fit, nothing is sent. |
| The server restarts after midnight Pacific | Everything spent or reserved so far |

The [spending tests](../src/server/spending.test.ts) reproduce each row with a simulated provider. The race repeats 20 times, because a single round on fresh connections passed even with the lock removed. [`npm run test:locks`](../scripts/test-locks.ts) takes the lock out and checks that the race then fails. Those tests cost nothing. The [two paid development runs](model-comparison.md) settled all 120 calls against testing. On 2027-01-01, the day real players got the link, `npm run status` showed 156 paid calls for $0.283622 since the project began. Testing was $0.241753 of that and play was $0.041869.

## When judging fails

Only ten valid verdicts spend a try. Each row starts from a player with 8/10 and two tries left.

| What happens next | The player has | What the ledger counts |
| --- | --- | --- |
| The judge returns nine verdicts | 8/10 and two tries | The actual cost |
| The judge doesn't answer within a minute | 8/10 and two tries | The full reservation |
| The money can't cover another reading | 8/10 and two tries | Nothing, because no call is sent |
| Their network has caused 12 paid readings today | 8/10 and two tries | Nothing, because no call is sent |
| They give up while a reading is running | A finish with 8/10 | The actual cost. The late verdicts add no try. |

The [judging tests](../app/api/tries/judging.test.ts) reproduce these rows through the submission route with a simulated judge. They also cover a retry after a failure, a reading lost in a crash and one that ends after midnight. The [spending tests](../src/server/spending.test.ts) check the one-minute limit.

After one reading, 60 browsers on the same network submitted different rules together. The [route test](../app/api/tries/judging.test.ts) saw five more readings and 55 refusals. Retrying a failed submission also counts. Yesterday’s keyed network hash and up to six start times go on the next paid reading after their minute expires, or at daily cleanup. The [address checks](../src/server/guest.test.ts) cover untrusted forwarding headers and IPv6 addresses with a changing suffix.

The [spending tests](../src/server/spending.test.ts) hold eight calls open, race different networks for the 24th start in a minute and race for the last cents of the rolling $0.50 allowance. The minute and 24-hour windows span Pacific midnight. Only the daily allowance of 12 readings per network resets then. A temporary pause keeps the perfect example hidden and preserves saved judgments. The cumulative play allowance never resets.

When the money runs out, [a new visitor](../app/page.tsx) gets a notice and the labeled demo in place of the editor. A player keeps their scores, tries and **Give up**. Both can reveal one 10/10 example. The demo never reads the guest cookie, so it can't change anyone's score or finish their game. The [page tests](../app/page.test.ts) repeat this when a puzzle returns two days later.

That example is the puzzle's winning rule, so it must never help a live score. The [server](../src/server/demo.ts) shows it only once the money can't cover any new rule. Money held by a running reading may come back, so it doesn't count as spent. From then on the rule can't score in that day's game, even if someone had it read earlier. A player who already scored with it keeps that score. Review found four ways around an earlier version of this, and the [demo tests](../app/api/demo/route.test.ts) and judging tests now cover each one. A [test that plays random games](../app/api/tries/random-games.test.ts) looks for others. It fails on that earlier version.

Racing two tabs for the last try on PostgreSQL 17 exposed a bug that the embedded database had hidden. The server gave up its claim before it saved the try, so the second tab could pay for a reading it couldn't use. The claim now lasts until the try is saved. The [race tests](../app/api/tries/judging.test.ts) fail without that order or without either of the claim's unique keys. CI [takes out each one](../scripts/test-locks.ts) to make sure.

## Crossing Pacific midnight

The [judging tests](../app/api/tries/judging.test.ts) accept a third rule at 11:59:59 p.m. Pacific after scores of 7 and 9. At 12:00:02 a.m. the player sees **8/10** once. The response leaves out the earlier scores, words and all ten cases. Replaying the submission gets an expiry error. A refresh shows three new tries. A submission still waiting to reserve money at midnight stops without a charge.

One PostgreSQL test holds the claim open across midnight. Saving the third try and releasing the claim used to take two transactions. In between, a report could preserve a verdict the player never saw. Both changes now commit together. While the claim waits, the player can still report a miss shown on the second try. Only that report survives cleanup.

The [Chrome tests](../tests/browser-play.test.ts) delay a reply in transit, replay a late score in a different browser and restore a tab from memory. The [reporting tests](../app/api/tries/reporting.test.ts) send a report from yesterday’s open page at 12:59:59 a.m. and start cleanup one second later. A reviewer can still check that verdict.

The [cleanup tests](../src/server/cleanup.test.ts) use different words for a shared rule, a reported rule, a failed attempt and the explanations. They check the stored rows after two cleanups and settle an outstanding bill. Of the day itself, only [one row of numbers](#measuring-play) is left.

The [production check](../tests/build.test.ts) looks for distinctive wording in server output and [OpenTelemetry traces](../tests/record-traces.cjs) using the public practice puzzle. [Provider](../src/server/spending.test.ts) and [database](../src/server/postgres.test.ts) failures exercise errors that quote input. These are local checks. [The pilot](#where-players-words-could-end-up) also covers the services we use.

## Rotating puzzles

The first visit of a new day picks a puzzle from the ones saved in the database. A fresh puzzle goes first. With none left, the one that has rested longest comes back. The [rotation tests](../src/server/rotation.test.ts) check that order through a week without visitors, after a cleanup and while two visitors open the same day. A cleanup deletes the day’s game, so the day’s totals now keep the puzzle’s ID.

| When a puzzle comes back | What the [page tests](../app/page.test.ts) confirm |
| --- | --- |
| Anyone opens the page | Its own setting, goal, banned words and demo, with none of its cases |
| Someone picks each demo example | The score and cases from that puzzle’s file |
| The same player returns | Three tries and no earlier score. The old game takes no rule and the old link has expired. A rule that a friend shares today stays hidden until they finish again. |
| They submit an example and then a winning rule | Two of its cases with their reasons, then 10/10 and all ten with theirs |
| The money has run out | Its own demo and 10/10 example. A rule that was read on its first day still needs a paid reading. |

These tests rotate five public copies of the practice puzzle, each about another object. On a machine with the private puzzles, the first four rows run on those too, and the [production check](../tests/build.test.ts) serves each one from the built site. A failure prints letters, scores and case IDs, never a puzzle’s words.

`npm run save:puzzles` puts the [reviewed puzzles](../puzzles/reviewed.json) in rotation, or changes nothing if one isn’t ready. The [tests](../scripts/save-puzzles.test.ts) give it a changed case, a missing seal, an unfinished puzzle, a winning rule that scores 7, a broken file and a missing one. Each time it names the file, quotes nothing from it and saves none of the puzzles. A checkout without the private files can’t replace them with the practice puzzle.

An agent wrote the four newest puzzles. Their cases were [sealed](../puzzles/seals.json) in `b319cd8`, before any rule or reading was written down. A second agent then read them without the targets, verdicts or scores. It agreed with all 40 targets and gave each winning rule 10/10, with no verdict marked unsure. It was unsure of some demo verdicts, so three vague demo rules were replaced. Only their author has read the new ones.

On 2027-01-01 a person played all four without seeing the answers and approved them, so all five puzzles are in rotation. An agent scored their rules by reading the cases. The live judge then [read every winning rule](../scripts/check-puzzles.ts) at least twice, and all nine readings scored 10. It also read the person’s best rule for each puzzle and gave one 10 and three 9. The agent had given two of those three a 10. In one, the judge banned an action over a fact the case leaves out, which [ADR 2](adr/0002-missing-facts.md) forbids. The 13 readings cost $0.028.

## Measuring play

On 2026-12-28, two Chrome browsers shared one game on the production build, with local Postgres and [simulated OpenAI replies](../tests/simulate-openai.cjs). [Play it yourself](running.md#measure-play). **This is a rehearsal.** Its times and charges are simulated, and no money was spent.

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
| Cap refusals | Submissions turned down for spending or request limits, and other guests who found the budget spent | How many rules they would have tried |
| Tries | Whether the judge read the rule for that try, was already reading it or had read it before. A try that took a retry is counted apart. | Whether another reading would agree |
| Time to feedback | The time from **Submit rule** until the score is on the page, through any reload. After a retry it includes how long the player took to press the button. | How long a score took if its page closed first. The number timed shows the gap. |
| Cost | Every play call that day, including failed readings. Unconfirmed bills show the most they could cost. | What testing cost. It has its own allowance. |

After the cleanup, a day is one row of numbers. The [cleanup test](../src/server/cleanup.test.ts) plays a day with a shared rule, a report, a failed reading and a returning player, then reads every row left in every table. The rules, reasons, link and IDs are gone, apart from the verdict the player chose to report. The judge’s version and the puzzle’s ID are the only text left in the day’s row. Airtight [keeps no record of players](adr/0007-counts-without-players.md).

[Three mistakes](../src/server/measurements.test.ts) came up while building this. Reading the counts during a cleanup crashed, because the day moved between two tables halfway through. Each summary now reads a single snapshot. A count that couldn’t be saved hid a score that already was. Now the count is lost and the player still gets their reply. A review found the third. The server noted returning players after its last check for midnight, so a slow database could have let a finished result out late. It now settles that before it saves the score.

## Phones and browsers

On 2027-01-01 a demo rule opened on a phone couldn’t be closed again. Four agents then looked for more problems like that one. They played the production build that was live then, each on a private copy with its own Postgres and a simulated judge. One used imitation iPhones in WebKit, Safari’s engine. One used imitation Android phones in Chrome. One used Chrome, Edge, Firefox and WebKit as on a computer. The fourth lost replies, reloaded at bad moments, crossed midnight and spent the budget. Nothing touched the real site or cost money.

| Before | Now |
| --- | --- |
| A demo rule stayed open | Picking it again closes it |
| On a translated page, the first letter of a rule crashed the game | It can be played to the end |
| A reload lost the rule. After Back, the rule was there but **Submit rule** stayed off. | The rule comes back, counted and ready to submit |
| After a lost reply, touching the text and submitting again spent a second try | The same words are still the same submission |
| The box emptied after each score, so improving a rule on a phone meant typing it again | The rule stays, and **Submit rule** waits until its words change |
| A space after the last word bought a second reading, which could score differently | [The server drops it](../app/api/tries/judging.test.ts) |
| On a narrow phone, a double tap on **Give up** could finish the game | The question waits for the second tap to pass |
| A phone that slept past midnight still showed yesterday’s game as open | When it wakes, it says to refresh for the new game |
| A game finished in another tab answered with “You’ve finished today’s puzzle” and no result | The result opens |
| Messages about a failed finish or report, and a friend’s rule after finishing, could be off the screen | They’re scrolled into view |
| If the page’s code never arrived, the buttons did nothing | A message says to refresh or update the browser |

The [play tests](../tests/browser-play.test.ts) and [sharing tests](../tests/browser-sharing.test.ts) repeat the others in Chrome, along with smaller ones. Each new test fails on the version that was live.

Three fixes went wrong first. Chrome 159 returns a promise from `scrollIntoView`, and an effect that passed it on to React crashed the demo on the second rule. Letting a tap outside close a question worked in Chrome. In Safari’s engine and Firefox the same tap also pressed the button behind it, so a question still closes only with its own button or Escape. Sending the page with the last rule already in the box lost whatever a player typed before the code arrived, because React overwrites a filled box when it starts. The box now arrives empty and fills in a moment later.

Two changes affected the [pilot check](../scripts/pilot.ts). Both tabs in the race for the last try now show the result, and it took that for two scores. It counts the server’s replies instead. Bea can’t repeat a rule that just scored, so they submit one that Alex had read.

Imitation phones have no keyboard on the screen, no translation menu and no automatic zoom. WebKit on Windows also doesn’t enlarge text when a phone is held sideways. Those [need a real phone](../.scratch/phones/issues/01-phones-and-browsers.md).

## Checking the pilot

The [pilot check](../scripts/pilot.ts) plays today’s game as two guests. It looks up what each step saved and cost, and searches every reply for anything private that the page doesn’t show. Its four rules allow or ban everything, so each one should score exactly 5/10.

On 2026-12-28 it played the unlisted site on Vercel, with the real judge and our Neon database. Three of four runs passed every step. The other stopped when [a connection died](#connections-that-die), because the check gave up after 20 seconds. It now waits longer, and the last run used that version. Every try in all four runs scored 5/10 with `gpt-6.1-terra-v1`. Together they cost $0.019804.

On 2026-12-31 we updated the site to `e486f81`, where [puzzles take turns](#rotating-puzzles) and each one has its own illustration. The check passed there on its first run and cost $0.005383. All five tries scored 5/10. The site’s logs from that run held nothing private.

On 2027-01-01 we updated it to `6e79f97` and began counting [real players](running.md#measure-play). The check refuses to play on their days, so we only opened the page on a phone and a laptop screen.

Later that day we updated it to `9cc58cd`, which has the [fixes for phones and browsers](#phones-and-browsers). A script opened the site just before and just after, as an iPhone in WebKit, as two sizes of Android phone in Chrome and as a computer in Chrome and Firefox. It picked a demo rule twice and wrote a rule without submitting it. Before, the demo rule stayed open and a reload lost the written one. Afterwards the demo rule closed and the written one came back. The site’s logs from those visits held no errors and nothing private.

| What the guests did | What the check confirmed |
| --- | --- |
| Both submit the same new rule at the same moment | One score for both and one paid call |
| Alex reloads during the next reading | The score appears without another submission |
| Bea submits a rule that was already read, loses the reply and retries | A tie for one try and no charge |
| Bea cancels giving up, then confirms | The try survives canceling. Finishing shows all ten cases. |
| Alex opens Bea’s link with a try left | Both scores, with Bea’s rule held back |
| Alex submits two rules from two tabs with one try left | One score, one refusal and one paid call. Then Bea’s rule appears. |
| Alex disagrees with a verdict | One report, and the score stays |
| Every new rule claims to come from another network | [Vercel replaces the made-up address](https://vercel.com/docs/headers/request-headers). All eleven paid calls counted toward one network’s daily limit. |

A [second rehearsal](../tests/pilot.test.ts) uses simulated replies and moves the server’s clock through one bad night. [Run both without paying](running.md#host-it-on-vercel).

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
| Nobody visits from 2026-12-29 until 2:25 a.m. Pacific on 2026-12-31 | The cleanup ran by itself. 2026-12-28 was gone, and no later day had opened. |
| Someone visits after that | The page took 2.9 seconds. It opened the new day with the saved puzzle and `gpt-6.1-terra-v1`, and nothing was spent. |

Preparing for Vercel turned up three faults that local play had hidden:

- **No puzzle.** A host has no private files, so the first visit would have failed. Each day now [opens with a puzzle saved in the database](../src/server/rotation.test.ts).
- **Lost connections.** Neon closes its connections when it goes to sleep. [Losing one](../src/server/postgres.test.ts) used to stop the whole server.
- **Distance.** This computer is far from the database, and a new rule took 14 to 19 seconds to score. The site [runs next to its database](../vercel.json).

### Connections that die

Two scores on the real site took 21 and 23 seconds, because the request got lost the first time. From our network, every open connection to the site dies every minute or two without a word. Windows notices after 19 seconds, and then Chrome sends the request again. Nobody loses a try or pays twice.

The site isn’t the cause. We held connections open to it and to a `vercel.app` name that belongs to no project, which share the same two addresses. In three minutes all twelve died together, twice, while new ones worked at once. In another test, connections to two other sites held while ours died. We can’t tell from here whether players on other networks will see this. If they do, `npm run measurements` will show scores that took over 20 seconds.

### Where players’ words could end up

| Service | What it can keep | Still to check |
| --- | --- | --- |
| Vercel’s logs | Each request’s path, country and browser for an hour, and whatever the server prints. We searched everything it kept from the four runs and found nothing private. | Nothing |
| Vercel’s traces | Nothing so far, including after the deployments on 2026-12-31 and 2027-01-01. [New projects should trace every request](https://vercel.com/docs/tracing/configure-tracing#default-tracing-for-new-next.js-projects), but this one has no tracing rule. The traces recorded in the rehearsals held nothing private. | Look again after the next deployment, because it may turn them on |
| Neon’s logs | No statements (`log_statement` is `none`). Errors leave out the values that caused them (`log_error_verbosity` is `terse`). We read both settings on 2026-12-28. | Nothing |
| OpenAI | We ask it not to store requests. Its abuse logs [can still hold them for 30 days](first-build.md#before-the-first-submission). | Nothing |
| Error reports | Nothing, because Airtight doesn’t send any | Nothing |
| The player’s own browser | The rule they’re writing. It stays in that tab until it has a score, a new day opens or the tab closes. | Nothing |

**The decision is go**, made on 2026-12-31. The link can go to testers, and sending it is a separate step.

Until then we held it back, because nobody had seen the nightly cleanup run by itself. [`npm run status`](running.md#host-it-on-vercel) showed that it had. The cleanup leaves [a row of numbers](#measuring-play) for every day it deletes, even one that somebody only opened. The last row was 2026-12-28, so no visit had started the cleanup.
