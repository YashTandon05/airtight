# 02: Record 100 human readings

**What to build:** A person reads ten rules against all ten cases before seeing any model answers.

**Blocked by:** 01 Replay one office fridge rule

**Status:** ready-for-human

## Acceptance criteria

- [ ] Collect ten reference verdicts per rule by case ID. Include rules that allow too much, ban too much, specify setup, depend on missing facts and should score 10/10. Check the wording against the puzzle limits.
- [ ] The reader judges the exact wording independently of the goal, targets, fixed answers and model outputs. Record human disagreement separately. Never fill missing readings with model output or puzzle targets.
- [ ] Check the agreed interpretations of explicit labels, absent evidence, refusal after asking and vague clauses alongside specific restrictions. Confirm the winning rule against the sealed targets after labeling.
- [ ] Verify 100 distinct human rule–case decisions and mark them as development evidence. Keep related paraphrases together and record which pairs people agree mean the same thing.

**Decisions** · Q9, Q13–15, Q29, Q33 · ADR 2
