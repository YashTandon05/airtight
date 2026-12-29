# 09: Handle limits and failed judgments

**What to build:** Keep previous scores and unspent tries. Offer a separate demo if judging is unaffordable.

**Blocked by:** 05 Recover retries and reuse judgments · 08 Enforce the $20 cap with simulated calls

**Status:** done

## Acceptance criteria

- [x] Apply server request limits independently of browser progress and remaining tries. Reject unsafe or stale submissions before a paid request. A fresh browser cannot bypass the spending controls.
- [x] Using a simulated provider, return nine answers, time out and exhaust the allowance after 8/10. Each leaves 8/10 and two tries. Keep charge accounting separate from tries and let the player confirm giving up.
- [x] When a fresh judgment is unaffordable, new visitors see a clearly labeled, pre-scored demo for the active puzzle. A perfect demo example cannot change a live score, finish the game, create a shareable result or unlock a friend’s rule.
- [x] Keep the demo available without a paid request. Exercise the fallback when a reviewed puzzle returns. Simulate all provider traffic in these checks.

**Decisions** · Q11, Q19, Q27, Q31 · ADRs 4, 6

## Comments

- **From ticket 08.** A paid call can't run inside [`playGame`](../../../src/server/game.ts)'s transaction. [`dispatch`](../../../src/server/spending.ts) has to commit its reservation in a transaction of its own, and opening one inside another throws. Judge outside the transaction, then recheck the dated game, tries and submission before saving the score.
- **From ticket 05.** The locks for one guest and for shared wording end with that transaction, so they won't cover a call made outside it.

Implemented on `ticket-09` on 2026-12-25.

- [`playGame`](../../../src/server/game.ts) carries out an action in one transaction, has the [judge](../../../src/server/judge.ts) read outside it, then carries it out again, so the tries are checked after the reading too. The date is checked once, on arrival. A reading that ends after midnight belongs to the game that accepted it (Q38).
- A `pending_readings` row claims the wording and the guest until the try is saved. A claim left by a crash expires after 75 seconds. A submission ID belongs to the first guest who sends it, even if the judge fails.
- One network can cause 60 paid readings per Pacific day. The agent chose that number, and `DAILY_CALLS_PER_NETWORK` in the [spending guard](../../../src/server/spending.ts) changes it. No daily limit covers everyone together, so the $15 allowance is the only thing that stops a wider spike.
- The demo's 10/10 example is the puzzle's own winning rule. This is the deliberate reveal ticket 01 asked for. It gives the puzzle away, so the server shows it only once the money can't cover any new rule. Money held by a running reading doesn't count as spent. After that the rule can't score in that day's game, even if someone had it read earlier.
- A demo request now names its dated game. Before, a page left open past midnight got the new puzzle's score for an old example.
- Daily games still open with the fixed readings, which never run out, so local play doesn't show the fallback. A production build with a temporary simulated judge showed it in headless Chrome: a failed reading, a player with 8/10 running out, a visitor whose editor closes, a new visitor on a phone, a tab left open while another one played, and the finish. The [browser tests](../../../tests/browser-play.test.ts), added later, check that the open tab refreshes itself and catches up after a refusal.
- Review found that the demo could show the winning rule while it could still score: when someone had already had it read, when a running reading held the last of the money, when the money covered a short rule but not the longest one, and when the ledger was missing. It also found that a tab left open hid the latest score and **Give up**. All are fixed. Random play on PostgreSQL 17 with failing readings and a shrinking allowance then broke no rule.
- [Portfolio evidence](../../../docs/portfolio.md#when-judging-fails) covers incomplete verdicts. The [combined checks for tickets 08–10](../../../docs/portfolio.md#try-it-without-credentials) passed on the ticket 10 merge.
