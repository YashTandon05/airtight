# 02: Record 100 human readings

**What to build:** A person reads ten rules against all ten cases before seeing any model answers.

**Blocked by:** 01 Replay one office fridge rule

**Status:** done

## Acceptance criteria

- [x] Collect ten reference verdicts per rule by case ID. Include rules that allow too much, ban too much, specify setup, depend on missing facts and should score 10/10. Check the wording against the puzzle limits.
- [x] The reader judges the exact wording independently of the goal, targets, fixed answers and model outputs. Record human disagreement separately. Never fill missing readings with model output or puzzle targets.
- [x] Check the agreed interpretations of explicit labels, absent evidence, refusal after asking and vague clauses alongside specific restrictions. Confirm the winning rule against the sealed targets after labeling.
- [x] Verify 100 distinct human rule–case decisions and mark them as development evidence. Keep related paraphrases together and record which pairs people agree mean the same thing.

**Decisions** · Q9, Q13–15, Q29, Q33 · ADR 2

## Comments

2026-12-25: One person recorded all 100 readings. They stay in the ignored `private/readings/` folder.

- `npm run read` opens the reading page. `npm run check:readings` checks for gaps, repeats and rules over the puzzle limits, naming IDs only.
- The winning rule matches all ten sealed targets by this reading. The reader judged both possible paraphrase pairs to mean the same thing. Four decisions are marked unsure.
- Nine first answers, on a vague-clause rule and a missing-facts rule, didn't fit Q15 and Q9. The reader was told so, re-read both rules and changed all nine. The original set is kept. Ticket 12 should also report agreement against the originals, and without those two rules.

2026-12-28 — A second reader reported no prior exposure and completed all 100 decisions before model results were shared. Three were marked unsure. The [reading page](../../../src/readings/server.ts) kept the answers hidden. `npm run check:readings` verified both sets, both equivalent pairs and both 10/10 readings of the winning rule. The [comparison](../../../docs/model-comparison.md#what-the-readers-saw) records zero differences from the revised set and nine from the originals.
