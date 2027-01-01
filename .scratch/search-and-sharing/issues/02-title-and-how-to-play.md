# Say what Airtight is in its title, and explain it on a page of its own

**What to build** A title that tells a stranger what this is, and a how-to-play page that shows one whole game.

**Blocked by** 01

**Status** needs-info

The user asked for a plan first. They still have to choose the title and approve the page.

## The title

“Airtight” by itself could be a lunch box. The title shows in Google, in browser tabs and under the picture of a shared link.

- **Home page title (recommended):** Airtight: a daily puzzle about loopholes
- **Other choices:** “Airtight: write a rule, find the loophole” or “Airtight, the daily loophole puzzle”
- **Home page description:** Write one rule in 15 words, then see which of ten hidden cases break it. Free, no sign-up, and everyone gets the same puzzle each day.
- **How-to-play title:** How to play Airtight, with a full example
- **How-to-play description:** See a whole game of Airtight, from a first try at 7/10 to a perfect score, and how an AI model reads your rule.

An iPhone names a home-screen icon after the title. Set that name to “Airtight” separately, without turning on full-screen mode.

## The page

**Who reads it.** Someone who came from a search, a game list or a friend and wants to know what this is before they play. Also a player who lost a point and can’t see why.

**What they should leave with.** A rule can break in two ways. It can let the wrong thing through, or block something harmless.

**The idea.** The page is a finished game you can read, in the game’s own layout. The public café puzzle stays on the left and its three tries scroll by on the right. On a phone they stack.

1. **The puzzle.** One sentence on how to play, then the scene, setting, goal and banned words.
2. **Try 1, 7/10.** “Take only one umbrella. Never give or sell it to anyone.” Mia keeps one for good, and Ana can’t help a friend.
3. **Try 2, 9/10.** “Take only one umbrella. Bring it back by the next evening.” Mia is stopped. Ana is still blocked.
4. **Try 3, 10/10.** “Take up to two umbrellas. Bring back every umbrella you take by the next evening.”
5. **All ten cases**, folded, with how each try did.
6. **The rules** in four lines, and **Who reads your rule?** It says plainly that an AI model does, that it never sees the goal, and that a person checks what players dispute.
7. **Play today’s puzzle**, the same yellow button as Write a rule.

Keep the three steps behind How to play in the game, for someone in the middle of a try. Add a link there to the full example. A mockup is in the main checkout’s ignored `docs/local/how-to-play/`.

**Leave out.** A box to try a rule, because every reading costs money. Past puzzles, because they come back. Special markup for questions and answers, because [Google stopped showing it](https://developers.google.com/search/updates) in June 2026.

## Acceptance criteria

- [ ] The home page has the chosen title and description, and an iPhone’s home-screen icon is still named “Airtight”.
- [ ] `/how-to-play` shows the café puzzle and tries that score 7, 9 and 10, with the same words the game uses. Vercel never gets the puzzle files, so the page has its own copy and a test compares it with the practice puzzle.
- [ ] The page opens without JavaScript, a cookie, the database or a paid reading, so a crowd of visitors costs nothing.
- [ ] It fits a 320px phone without scrolling sideways, in light and dark.
- [ ] The game links to it and it links back. It has its own address for search engines and a line in the sitemap.
- [ ] [The visit counter](../../../app/visit-analytics.tsx) counts it. Today it skips every page but the game.
