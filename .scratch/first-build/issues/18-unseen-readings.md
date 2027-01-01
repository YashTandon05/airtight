# 18: Seal 400 unseen human decisions

**What to build:** Collect readings for 40 new rules, resolve ambiguity with a second reader and freeze the judge.

**Blocked by:** 16 Rotate five reviewed puzzles

**Status:** ready-for-human

## Acceptance criteria

- [ ] Have people label ten cases each for 40 fresh rules before seeing model output. Keep paraphrase families together and out of development. Do not tune on held-out answers.
- [ ] Use a second reader to resolve ambiguities before the run and record disagreements. Confirm 400 distinct unseen decisions and 500 human decisions in total, including the original 100.
- [ ] Record the candidate model, settings, judge instructions and scoring version before evaluation. Check that the remaining $5 testing allowance can bound the run. If not, hold the run with the unseen set intact.

**Decisions** · Q29–30, Q33, Q39 · ADRs 4, 6

## Comments

- **From ticket 16.** `npm run read` and `check:readings` only know [the fridge](../../../scripts/readings-files.ts), so extend them before labeling rules for the other four puzzles. The person reviewing those puzzles sees their answers, so they can’t be a reader. Pick people who haven’t played them, because the game shows players what the judge made of the same cases.
