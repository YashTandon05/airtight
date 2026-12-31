# 01: Try three puzzles based on recent news

**What to build:** Find out whether recent news can supply good puzzles. Make three, play them and decide whether to prepare some every week.

**Blocked by:** First build [16 Rotate five reviewed puzzles](../../first-build/issues/16-puzzle-rotation.md) · [17 Give Airtight its illustrated identity](../../first-build/issues/17-illustrated-identity.md)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Go through two different weeks of news. Record how many stories turned up, how many could become a puzzle and why the others couldn’t. Keep the stories themselves in `private/`, because they give away coming puzzles.
- [ ] Use only stories about an everyday rule that had a side effect or divided people. Skip deaths, crime, illness, politics and anything that needs a named private person. Leave real people, companies and places out of the puzzle, so the judge can’t answer from what it knows about the real rule.
- [ ] Write three puzzles in our own words and give each one the [same checks](../../../docs/evidence.md#rotating-puzzles) as the first five, including a person who plays it before seeing its file. Have a second reader write five obvious rules for each. A puzzle is too easy if one of them scores 8 or more.
- [ ] Save each story’s headline, publisher, date and link with its puzzle, and show them only after the player finishes. Nothing sent to the browser before that may contain them. The date stays visible when the puzzle comes back. The link must not tell the other site where the player came from, because Airtight’s address is unlisted.
- [ ] Open every link again before saving its puzzle. If the page is gone, show the headline, publisher and date without a link.
- [ ] Record how many drafts it took, how long a person needed for each review and what the first rules scored. Decide from that how many new puzzles to prepare each week and whether a script should do the early steps. Add the answer to the [decision record](../../../docs/decisions.md).

**Decisions** · Q10, Q12, Q21, Q32, Q34 · ADRs 1, 3

## Comments

- **Where this came from.** Q10 left fresh AI-written puzzles until the rest of the game is built. On 2026-12-31 the idea came up to prepare each week’s puzzles the week before, base them on recent events and link to the story.
- **A first look on 2026-12-31.** Seven searches found three usable stories from December. One of the four pages we opened was already gone. That’s too few to fill every day, so expect a mix of news and other puzzles. The three are in the main checkout’s `private/news-stories.md`.
- **What rotation already does.** Fresh puzzles go first and older ones fill the other days, so a week with three new puzzles still has a game every day. Puzzles saved together open in the order of their IDs.
- **What has to change.** [`puzzleSchema`](../../../src/game/puzzle.ts) drops any field it doesn’t know, so add the source there first. A puzzle that’s already saved can’t gain one without a new ID. The names in `seals.json` and `reviewed.json` are public before a puzzle’s day, so choose ones that don’t give the story away.
- **Pictures.** After ticket 17, a puzzle without its own picture gets a neutral one. A new picture ships with the app, so it needs a deploy. A new puzzle doesn’t.
- **Cost.** An agent can write and check puzzles in a session without any API calls. Scoring 20 rules with the real judge would cost about four cents a puzzle, going by the 18 play calls in the ledger so far. Ask before spending it. A scheduled job would need its own budget, because the $20 cap covers testing and play.
