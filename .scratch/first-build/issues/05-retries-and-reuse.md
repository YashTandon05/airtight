# 05: Recover retries and reuse judgments

**What to build:** A lost reply costs no extra try. Repeating the rule deliberately costs a try, with the same verdicts.

**Blocked by:** 04 Revise, finish and reveal

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Give each deliberate submission its own identity. Replay a lost response with the same identity and get 7/10 once. Submit the same words deliberately and get 7, 7 with one try left. Recover that second response without adding a try.
- [ ] Two simultaneous guests entering identical wording on the same date, puzzle and judge version share one valid ten-verdict judgment. They retain separate histories. Paraphrases, later dates and different versions do not reuse it. A second guest who receives 7/10 has two tries left.
- [ ] With one try remaining, race submissions and a finish. Persist only a valid outcome with no fourth try or post-finish score. Incomplete readings never become reusable judgments.

**Decisions** · Q16–19, Q37 · ADR 4
