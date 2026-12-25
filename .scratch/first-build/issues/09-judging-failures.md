# 09: Handle limits and failed judgments

**What to build:** Keep previous scores and unspent tries. Offer a separate demo if judging is unaffordable.

**Blocked by:** 05 Recover retries and reuse judgments · 08 Enforce the $20 cap with simulated calls

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Apply server request limits independently of browser progress and remaining tries. Reject unsafe or stale submissions before a paid request. A fresh browser cannot bypass the spending controls.
- [ ] Using a simulated provider, return nine answers, time out and exhaust the allowance after 8/10. Each leaves 8/10 and two tries. Keep charge accounting separate from tries and let the player confirm giving up.
- [ ] When a fresh judgment is unaffordable, new visitors see a clearly labeled, pre-scored demo for the active puzzle. A perfect demo example cannot change a live score, finish the game, create a shareable result or unlock a friend’s rule.
- [ ] Keep the demo available without a paid request. Exercise the fallback when a reviewed puzzle returns. Simulate all provider traffic in these checks.

**Decisions** · Q11, Q19, Q27, Q31 · ADRs 4, 6
