# 05: Recover retries and reuse judgments

**What to build:** A lost reply costs no extra try. Repeating the rule deliberately costs a try, with the same verdicts.

**Blocked by:** 04 Revise, finish and reveal

**Status:** ready-for-agent

## Acceptance criteria

- [x] Give each deliberate submission its own identity. Replay a lost response with the same identity and get 7/10 once. Submit the same words deliberately and get 7, 7 with one try left. Recover that second response without adding a try.
- [x] Two simultaneous guests entering identical wording on the same date, puzzle and judge version share one valid ten-verdict judgment. They retain separate histories. Paraphrases, later dates and different versions do not reuse it. A second guest who receives 7/10 has two tries left.
- [x] With one try remaining, race submissions and a finish. Persist only a valid outcome with no fourth try or post-finish score. Incomplete readings never become reusable judgments.

**Decisions** · Q16–19, Q37 · ADR 4

## Comments

Implemented on `ticket-05` on 2026-12-25. Status stays open until the branch reaches `main`.

- The [submission checks](../../../app/api/tries/route.test.ts) cover retries, conflicting IDs, separate guest histories, paraphrases, judge versions, Pacific dates, incomplete readings and a race for the last try. The [production checks](../../../tests/build.test.ts) recover concurrent deliveries and the final score.
- In Chromium on the practice puzzle, three dropped replies including a gateway timeout and a simulated rate limit on one retry led to seven requests with three IDs. Each retry recovered its score, and refresh restored the finished game.
- On PostgreSQL 17.5, 24 simultaneous guests each received 7/10 with two tries left and identical verdicts at finish. In 30 races between two submissions and a surrender, exactly one finish persisted each time. Across all 54 guests the same rule used one ten-verdict judgment.
- Reapplying [the schema](../../../src/server/schema.sql) to a database from `d79c71f` preserved an existing judgment and score. [Portfolio evidence](../../../docs/portfolio.md#saving-a-try) shows the three submission histories.
- Review caught two ways an unsuccessful delivery could affect later play. A failed retry now keeps the original ID, and a request using another guest’s ID stops before it can establish a judgment.
