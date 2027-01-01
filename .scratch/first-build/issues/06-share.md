# 06: Compare results with a friend

**What to build:** Show scores immediately and optionally reveal a best rule after the recipient finishes.

**Blocked by:** 04 Revise, finish and reveal

**Status:** done

## Acceptance criteria

- [x] For 7, 9, 9 show scores in order and highlight the best. Allow either 9-point rule or scores alone. Reject any attempt to include the 7-point rule.
- [x] Use an opaque link. In a second browser verify all four combinations of sender inclusion and recipient finish. Scores appear while the link is valid. Wording appears only when both conditions hold.
- [x] Keep wording out of URLs, previews and unauthorized responses. Check the Pacific date on every read. Neither a demo nor a previous appearance of the puzzle unlocks a rule.

**Decisions** · Q8, Q18, Q22–24 · ADR 5

## Comments

- **From ticket 09.** The demo never reads the guest cookie, so neither an example nor the revealed 10/10 rule creates a try or a finish. If sharing and unlocking depend on the guest's own finished game, the demo can't reach them. Once the demo has shown the 10/10 rule, submitting it gets a 409 for the rest of that day, but a score someone already earned with it stands.
- **From the ticket 09 retro.** [`chrome.ts`](../../../tests/chrome.ts) opens the production build in Chrome. Each `visit()` starts as a new guest with cookies of its own, so it can stand in for the second browser.

Implemented and reviewed on 2026-12-26.

- [Sharing tests](../../../app/api/tries/sharing.test.ts) verify distinct tied rules, rejected choices, a perfect demo, a returning puzzle and both Pacific clock changes. A separate Postgres test blocks two requests across midnight and verifies neither returns a link or result.
- [Chrome tests](../../../tests/browser-sharing.test.ts) cover all four combinations in isolated guest sessions, previews, an open result on fast and slow device clocks, and a tab restored after finishing elsewhere.
- [Portfolio evidence](../../../docs/evidence.md#comparing-results) includes a [practice walkthrough](../../../docs/running.md#compare-with-a-friend). Deleting expired records remains in ticket 10. Measuring invitations and resulting games remains in ticket 14.
