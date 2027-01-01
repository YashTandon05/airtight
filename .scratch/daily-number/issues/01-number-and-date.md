# 01: Give each day's game a number and a date

**What to build:** Number and date each day’s game, as other daily games do. Show both when the page opens and in the message a player copies for friends.

**Blocked by:** None

**Status:** done

## Acceptance criteria

- [x] The page opens with “Airtight #1 · January 1, 2027” above the puzzle’s title. That day is #1, because real players first had the link then. Each Pacific day adds one, and a returning puzzle gets a new number.
- [x] The message a player copies starts with the same number and date, shows every score in order and ends with the link. It never contains a rule.
- [x] On a phone, **Write a rule** and **Submit rule** stay on the first screen wherever they fit before.

## Verification

- The [number](../../../src/game/dateline.test.ts) is checked across both clock changes and a leap day. The [page test](../../../app/page.test.ts) opens the same puzzle one second before midnight Pacific and again at midnight.
- The [message](../../../src/game/share-message.test.ts) is checked word for word. A [Chrome test](../../../tests/browser-sharing.test.ts) copies it on a small phone and compares its first line with the page. Copying it by hand also takes the whole message in WebKit, Firefox and Chrome.
- With all six puzzles on a 390 × 664 phone, **Submit rule** moved down by 4 pixels and still fits wherever it fit before. **Write a rule** moved down by 6. The [smallest phone](../../../tests/browser-play.test.ts) has a test of its own.

## Comments

- **Where it goes.** Three places were compared on the real page. Under the wordmark it was easy to miss on a laptop. Below the title it took more room. Above the title it’s the first thing a friend reads after tapping a link that starts with the same words.
- **Why the number comes from the date.** Counting saved games would skip a day that nobody opened and would include the rehearsals before January 1. Changing the first day later would renumber messages that people have already sent.
- **The message replaced a bare link.** **Copy link** used to copy only the address, so the button is now **Copy message**. Someone who pastes it into an address bar gets a search instead of the result.
- **Found on the way.** On a phone, the notice that the page didn’t finish loading would have touched the new line for a returning player. Notices now keep their distance from whatever follows.
- **From the phones ticket.** [Phones have a share menu too](../../phones/issues/01-phones-and-browsers.md). It could take the same message.
- **Online since 2027-01-01.** The site runs `c1cf265`, and [CI passed on that merge](https://github.com/YashTandon05/airtight/actions/runs/53197805638). It went live before anyone had submitted a rule that day. The page and the message were checked there in two browsers that went offline before playing, so it took no tries.
