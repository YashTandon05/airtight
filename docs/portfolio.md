# What a reviewer should be able to verify

Guests can revise rules with fixed readings, finish their daily puzzle and inspect all ten cases for their best rule. The demo remains separate. No live model has judged a rule and no live results have been measured.

Each item belongs to the numbered first-build tickets below. When completing those tickets, link the public evidence here and check the item only after someone can reproduce or inspect it. Update the project status above and in the README as the build progresses.

## Try it without credentials

- [x] **01** Give a fresh clone one documented way to start the demo and one to run the tests without credentials or paid requests. Use a public practice fixture distinct from the sealed playable puzzle. Show a score and the reasons for two different kinds of miss.
  - Evidence: [how to run it](../README.md#run-the-demo), the [practice puzzle](../puzzles/practice-umbrellas.json), the [scoring tests](../src/game/score.test.ts) and the [build checks](../tests/build.test.ts). The second practice example scores 7/10 with one reason each way.
  - Verified on 2026-12-25 from an anonymous clone of commit `3b5e022`: the demo, `npm test` and `npm run test:build` all worked without credentials or the private puzzle.
- [ ] **03–05** Show one submission from browser to server to Postgres in a small diagram. Explain why a delivery retry, deliberate repeat and second guest produce different histories. Link the tests that prove it.
  - Ticket 03 covers [saving a try](#saving-a-try) and [resuming in one browser](../tests/build.test.ts). Ticket 04 covers [finishing and revealing cases](#finishing-and-revealing-cases). Ticket 05 still needs to prove that a delivery retry recovers the original submission while a deliberate repeat creates a new one.
- [ ] **08–10** Run offline tests and typechecking in CI without production secrets. Link a passing run showing the three-cent race, uncertain billing, incomplete verdicts and a late score across Pacific midnight.
  - Ticket 08 covers [the three-cent race and uncertain billing](#holding-the-20-cap). Still to do are the link to a passing CI run, incomplete verdicts (ticket 09) and the late score (ticket 10).

### Saving a try

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Next.js
    participant P as Postgres
    B->>S: Open the puzzle
    S-->>B: Daily game ID and guest cookie
    B->>S: Submit the game ID and exact rule with the cookie
    S->>P: Find today's Pacific game and this guest's tries
    S->>S: Check the rule and score its fixed reading
    S->>P: Link the submission and judgment in a scored try
    P-->>S: Commit the updated history
    S-->>B: Two tries left, 7/10 and two misses
    B->>S: Refresh with the cookie
    S->>P: Read this guest's tries for today's game
    S-->>B: Restore the score and limited feedback
```

The browser and server run [the same rule checks](../src/game/rule.test.ts). The [submission route](../app/api/tries/route.ts) accepts a small same-origin JSON request. The [server](../src/server/game.ts) checks the dated game, remaining tries and exact wording. A phrase without a fixed reading earns no score. No model is called.

The [database](../src/server/schema.sql) gives the day's puzzle one judge version. Two guests can use the same judgment. Each scored try points to a separate submission, so each guest sees only their own history. The [submission tests](../app/api/tries/route.test.ts) cover these histories, malformed input, stale pages and the three-try limit. Opening the page [sets the guest cookie](../proxy.ts) so two tabs can submit at once and [restore both scores](../tests/build.test.ts). [Try it locally](../README.md#submit-and-resume-a-try).

A deliberate repeat should add a try. A delivery retry should recover the original try. The server currently assigns the submission ID when saving a score, so after a lost reply, refresh to check the history before submitting again. Ticket 05 will let the browser identify a retry.

### Finishing and revealing cases

[Try the public practice puzzle](../README.md#finish-the-practice-puzzle). The [game checks](../app/api/tries/route.test.ts) cover limited feedback, all three ways to finish, rejected submissions after finishing and who can reveal the verified example. The [production checks](../tests/build.test.ts) verify that a refresh after 5, 9 and 7 shows all ten cases for try 2 while the example stays out of the response.

The [server](../src/server/game.ts) reads the verdicts from the judgment that earned the best score. It uses the first tied best rule for the case list. Confirming surrender takes the same guest lock as scoring a try. Canceling sends no request. The example requires a separate request from a browser that finished today’s puzzle, and the server checks its score against all ten targets before sending the wording.

### Holding the $20 cap

Testing has $5 and play has $15. Neither resets or borrows from the other. Before a paid call goes out, the [spending guard](../src/server/spending.ts) commits the most it could cost to a [ledger in Postgres](../src/server/schema.sql). Nothing is sent if the call is too large, its price is unknown, the ledger is missing or the money isn't there.

| What happens | What the ledger counts |
| --- | --- |
| Two 2¢ requests arrive with 3¢ left | One is sent. The other is refused before it reaches the provider. |
| The provider reports usage, even for a failed call | The actual cost, once |
| The call times out, reports no usage or its bill can’t be saved | The full reservation, until someone records the bill |
| The caller retries | A second reservation. If it doesn't fit, nothing is sent. |
| The server restarts after midnight Pacific | Everything spent or reserved so far |

The [spending tests](../src/server/spending.test.ts) reproduce each row with a simulated provider. The race repeats 20 times, because a single round on fresh connections passed even with the lock removed. On PostgreSQL 17 the repeated race fails without the lock. These are rehearsals. No model has been called and no money spent.

## Inspect the AI engineering

- [ ] **11–12** Publish the shared judge path and an offline evaluation command. Reproduce the two 8/10 scores with only 6/10 verdict agreement. Show exactly which inputs reach the judge and how code awards points.
- [ ] **12–13** Record the model versions, settings, instructions, scoring version and sample sizes. Compare both candidates on the same development data. Show human agreement by case and whole judgment, repeatability, paraphrase changes, invalid responses, latency and actual spend. Explain one tradeoff that determined the choice.
- [ ] **14–15** Publish aggregate observations with dates and denominators. Separate fresh from reused judgments, report time to visible feedback and cost per completed game including retries. Distinguish revisions, finishes, share actions and resulting games. Describe one change prompted by playtesting and what remains uncertain.

## Show the finished game

- [ ] **15–17** Put a short gameplay recording or screenshots near the top of the README using authored practice material. Show a revision and its effect. Keep the pilot URL unlisted until broad promotion is approved.
- [ ] **18–20** Publish the frozen evaluation report with matches out of 400 and complete judgments out of 40, including missing answers and unsuccessful runs. Show the beta decision and an authored reproduction of a verified error, identifying the affected version. Link the public game when eligible.

## Publication boundary

Keep active and returning puzzle packs, winning rules, unseen evaluations, private notes, credentials, player wording, raw provider traces and result links outside public Git history. Check screenshots, test artifacts and CI logs too. Use synthetic fixtures for public reproduction and label estimates, rehearsals and measurements separately.
