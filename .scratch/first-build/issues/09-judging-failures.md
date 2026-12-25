# 09: Handle limits and failed judgments

**What to build:** Keep previous scores and unspent tries. Offer a separate demo if judging is unaffordable.

**Blocked by:** 05 Recover retries and reuse judgments · 08 Enforce the $20 cap with simulated calls

**Status:** ready-for-agent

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

- [`playGame`](../../../src/server/game.ts) takes a turn in one transaction, has the [judge](../../../src/server/judge.ts) read outside it, then takes the turn again and rechecks everything. A `pending_readings` row claims the wording and the guest until the try is saved. A claim left by a crash expires after 75 seconds.
- One network can pay for 60 readings per Pacific day. The agent chose that number, and `DAILY_CALLS_PER_NETWORK` in the [spending guard](../../../src/server/spending.ts) changes it. No daily limit covers everyone together, so the $15 allowance is the only thing that stops a wider spike.
- The demo's 10/10 example is the puzzle's own winning rule. The page offers it only once readings are unaffordable, because it gives the puzzle away. This is the deliberate reveal ticket 01 asked for.
- A demo request now names its dated game. Before, a page left open past midnight got the new puzzle's score for an old example.
- Daily games still open with the fixed readings, which never run out, so local play doesn't show the fallback. A production build with a temporary simulated judge showed it in headless Chrome: a failed reading, a player with 8/10 running out, a visitor whose editor closes, a new visitor on a phone and the finish.
- [Portfolio evidence](../../../docs/portfolio.md#when-judging-fails) covers incomplete verdicts. The combined item stays open for the late score in ticket 10 and a passing CI run.
