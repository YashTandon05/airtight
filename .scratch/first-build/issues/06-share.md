# 06: Compare results with a friend

**What to build:** Show scores immediately and optionally reveal a best rule after the recipient finishes.

**Blocked by:** 04 Revise, finish and reveal

**Status:** ready-for-agent

## Acceptance criteria

- [ ] For 7, 9, 9 show scores in order and highlight the best. Allow either 9-point rule or scores alone. Reject any attempt to include the 7-point rule.
- [ ] Use an opaque link. In a second browser verify all four combinations of sender inclusion and recipient finish. Scores appear while the link is valid. Wording appears only when both conditions hold.
- [ ] Keep wording out of URLs, previews and unauthorized responses. Check the Pacific date on every read. Neither a demo nor a previous appearance of the puzzle unlocks a rule.

**Decisions** · Q8, Q18, Q22–24 · ADR 5

## Comments

- **From ticket 09.** The demo never reads the guest cookie, so neither an example nor the revealed 10/10 rule creates a try or a finish. If sharing and unlocking depend on the guest's own finished game, the demo can't reach them. Once the demo has shown the 10/10 rule, submitting it gets a 409 for the rest of that day, but a score someone already earned with it stands.
- **From the ticket 09 retro.** [`browser.test.ts`](../../../tests/browser.test.ts) plays the production build in Chrome. Each `visit()` starts as a new guest with cookies of its own, so it can stand in for the second browser.
