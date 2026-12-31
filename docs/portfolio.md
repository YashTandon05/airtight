# What a reviewer should be able to verify

Guests can write and revise original rules with GPT-6.1 Terra, the judge selected in the [paid comparisons](model-comparison.md). A [local rehearsal](evidence.md#judging-new-wording) exercises the live game with simulated OpenAI replies, and a second one shows how [play is measured](evidence.md#measuring-play). The [pilot check](evidence.md#checking-the-pilot) passed on the unlisted site with the real judge, so its link can go to testers. No real player has been measured yet.

Players can recover a lost reply without spending another try, finish their daily puzzle and inspect all ten cases for their best rule. They can compare rules after both friends finish and report a verdict without changing a score. At midnight Pacific, links expire and everyone gets three fresh tries. A late score appears once. The demo remains separate.

Each item belongs to the numbered first-build tickets below. When completing those tickets, link the public evidence here and check the item only after someone can reproduce or inspect it. If it needs more than a few lines, write it up in [how each part was checked](evidence.md). Update the project status above and in the README as the build progresses.

## Try it without credentials

- [x] **01** Give a fresh clone one documented way to start the demo and one to run the tests without credentials or paid requests. Use a public practice fixture distinct from the sealed playable puzzle. Show a score and the reasons for two different kinds of miss.
  - Evidence: [how to run it](../README.md#run-the-demo), the [practice puzzle](../puzzles/practice-umbrellas.json), the [scoring tests](../src/game/score.test.ts) and the [build checks](../tests/build.test.ts). The second practice example scores 7/10 with one reason each way.
  - Verified on 2026-12-25 from an anonymous clone of commit `3b5e022`: the demo, `npm test` and `npm run test:build` all worked without credentials or the private puzzle.
- [x] **03–05** Show one submission from browser to server to Postgres in a small diagram. Explain why a delivery retry, deliberate repeat and second guest produce different histories. Link the tests that prove it.
  - Follow [one submission and its retries](evidence.md#saving-a-try) through to [finishing and revealing cases](evidence.md#finishing-and-revealing-cases). The [submission tests](../app/api/tries/route.test.ts) check separate histories and judgment reuse. The [production checks](../tests/build.test.ts) cover concurrent deliveries, a lost final reply and refresh. The [browser tests](../tests/browser-play.test.ts) lose a reply in Chrome and recover its score.
- [x] **08–10** Run offline tests and typechecking in CI without production secrets. Link a passing run showing the three-cent race, uncertain billing, incomplete verdicts and a late score across Pacific midnight.
  - [CI passed on the ticket 10 merge `e73b6d9`](https://github.com/YashTandon05/airtight/actions/runs/51951237414). The [workflow at that commit](https://github.com/YashTandon05/airtight/blob/e73b6d997479976d2a2ecfd26702973f26aa3ce0/.github/workflows/check.yml) ran typechecking, the offline suite, PostgreSQL 17 and the lock checks. Reproduce [the three-cent race and uncertain billing](evidence.md#holding-the-20-cap), [incomplete verdicts](evidence.md#when-judging-fails) and [a late score](evidence.md#crossing-pacific-midnight) with [the local checks](../README.md#checks).

## Inspect the AI engineering

- [x] **11–12** Publish the shared judge path and an offline evaluation command. Reproduce the two 8/10 scores with only 6/10 verdict agreement. Show exactly which inputs reach the judge and how code awards points.
  - [Run both examples and print a request](../README.md#check-the-judge-offline). The [shared judge](../src/server/judge.ts) prepares the request for play and testing. The [scorer](../src/game/score.ts) awards points against targets. [Read the counts](judge-checks.md#reproduce-the-examples) or inspect the [rehearsal tests](../scripts/judge-examples.test.ts) and [agreement tests](../src/readings/evaluate.test.ts). These are synthetic checks.
- [x] **12–13** Record the model versions, settings, instructions, scoring version and sample sizes. Compare both candidates on the same development data. Show human agreement by case and whole judgment, repeatability, paraphrase changes, invalid responses, latency and actual spend. Explain one tradeoff that determined the choice.
  - [Measured comparison on 2026-12-28](model-comparison.md) at `f5e3451`. Sol matched both readers on 30/30 judgments. Luna matched 19/30. The extra $0.125938 for Sol avoided two false wins and three lost wins. [Simulated HTTP](../src/server/openai.test.ts) and [comparison tests](../scripts/comparison.test.ts) exercise the spending limits without paid calls. [CI passed on the ticket 12 merge `dd158d0`](https://github.com/YashTandon05/airtight/actions/runs/52266888671).
  - [Ticket 13 rehearsal](evidence.md#judging-new-wording) for `gpt-6.2-sol-v1`. [CI passed on the ticket 13 merge `9b95a4b`](https://github.com/YashTandon05/airtight/actions/runs/52286539372).
  - [Follow-up comparison](model-comparison.md#terra-and-higher-reasoning-for-luna) selected `gpt-6.1-terra-v1` for new live days. The [Postgres checks](../app/api/tries/live.test.ts) verify the model, notice and spending limits for both newly opened games and games still on Sol. [CI passed on the Terra merge `868442a`](https://github.com/YashTandon05/airtight/actions/runs/52319949806). It then judged the [check on the hosted site](evidence.md#checking-the-pilot).
- [ ] **14–15** Publish aggregate observations with dates and denominators. Separate fresh from reused judgments, report time to visible feedback and cost per completed game including retries. Distinguish revisions, finishes, share actions and resulting games. Describe one change prompted by playtesting and what remains uncertain.
  - Ticket 14 [rehearsal on 2026-12-28](evidence.md#measuring-play) with simulated replies. [CI passed on the ticket 14 merge `976e46e`](https://github.com/YashTandon05/airtight/actions/runs/52314056111). Observations from real players and the change they prompt remain. The [pilot check](evidence.md#checking-the-pilot) passed on Vercel, but its two guests aren’t players. [CI passed on the ticket 15 merge `a43c7d0`](https://github.com/YashTandon05/airtight/actions/runs/52950096618).

## Show the finished game

- [ ] **15–17** Put a short gameplay recording or screenshots near the top of the README using authored practice material. Show a revision and its effect. Keep the pilot URL unlisted until broad promotion is approved.
  - Nothing is recorded yet. [Ticket 17](../.scratch/first-build/issues/17-illustrated-identity.md) changes how the game looks, so the recording comes after it.
- [ ] **18–20** Publish the frozen evaluation report with matches out of 400 and complete judgments out of 40, including missing answers and unsuccessful runs. Show the beta decision and an authored reproduction of a verified error, identifying the affected version. Link the public game when eligible.

## Publication boundary

Keep active and returning puzzle packs, winning rules, unseen evaluations, private notes, credentials, player wording, raw provider traces and result links outside public Git history. Check screenshots, test artifacts and CI logs too. Use synthetic fixtures for public reproduction and label estimates, rehearsals and measurements separately.
