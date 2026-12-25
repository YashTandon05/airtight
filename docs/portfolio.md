# What a reviewer should be able to verify

The demo replays judgments written in advance. No AI model has judged a rule and no live results have been measured.

Each item belongs to the numbered first-build tickets below. When completing those tickets, link the public evidence here and check the item only after someone can reproduce or inspect it. Update the project status above and in the README as the build progresses.

## Try it without credentials

- [x] **01** Give a fresh clone one documented way to start the demo and one to run the tests without credentials or paid requests. Use a public practice fixture distinct from the sealed playable puzzle. Show a score and the reasons for two different kinds of miss.
  - Evidence: [how to run it](../README.md#run-the-demo), the [practice puzzle](../puzzles/practice-umbrellas.json), the [scoring tests](../src/game/score.test.ts) and the [build checks](../tests/build.test.ts). The second practice example scores 7/10 with one reason each way.
  - Verified on 2026-12-25 from an anonymous clone of commit `3b5e022`: the demo, `npm test` and `npm run test:build` all worked without credentials or the private puzzle.
- [ ] **03–05** Show one submission from browser to server to Postgres in a small diagram. Explain why a delivery retry, deliberate repeat and second guest produce different histories. Link the tests that prove it.
- [ ] **08–10** Run offline tests and typechecking in CI without production secrets. Link a passing run showing the three-cent race, uncertain billing, incomplete verdicts and a late score across Pacific midnight.

## Inspect the AI engineering

- [ ] **11–12** Publish the shared judge path and an offline evaluation command. Reproduce the two 8/10 scores with only 6/10 verdict agreement. Show exactly which inputs reach the judge and how code awards points.
- [ ] **12–13** Record the model versions, settings, instructions, scoring version and sample sizes. Compare both candidates on the same development data. Show human agreement by case and whole judgment, repeatability, paraphrase changes, invalid responses, latency and actual spend. Explain one tradeoff that determined the choice.
- [ ] **14–15** Publish aggregate observations with dates and denominators. Separate fresh from reused judgments, report time to visible feedback and cost per completed game including retries. Distinguish revisions, finishes, share actions and resulting games. Describe one change prompted by playtesting and what remains uncertain.

## Show the finished game

- [ ] **15–17** Put a short gameplay recording or screenshots near the top of the README using authored practice material. Show a revision and its effect. Keep the pilot URL unlisted until broad promotion is approved.
- [ ] **18–20** Publish the frozen evaluation report with matches out of 400 and complete judgments out of 40, including missing answers and unsuccessful runs. Show the beta decision and an authored reproduction of a verified error, identifying the affected version. Link the public game when eligible.

## Publication boundary

Keep active and returning puzzle packs, winning rules, unseen evaluations, private notes, credentials, player wording, raw provider traces and result links outside public Git history. Check screenshots, test artifacts and CI logs too. Use synthetic fixtures for public reproduction and label estimates, rehearsals and measurements separately.
