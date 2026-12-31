# 17: Give Airtight its illustrated identity

**What to build:** Use Impeccable later to keep Airtight recognizable as the daily subject changes.

**Blocked by:** 15 Verify the unlisted pilot

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Carry a consistent Airtight identity through play, revision, finish, sharing and the separate demo. Change the illustration with the puzzle without exposing hidden cases or a solution.
- [ ] Check the fridge and a second subject at narrow and wide sizes. Banned forms, word count, remaining tries, reasons, share permissions and demo status remain readable and usable.
- [ ] Verify the same game behavior and privacy boundaries with the illustrated experience. No dedicated design work is part of the initial fixed replay.

**Decisions** · Q34–35

## Comments

- **From ticket 15.** Vercel gets only the files that [`.vercelignore`](../../../.vercelignore) lists. If the illustrations need a new folder such as `public/`, add it there. A local build won't notice that it's missing.
- **From ticket 16.** The daily subjects are an office fridge, a bakery line, a mystery series, a hotel pool and a night train. Only their [names](../../../puzzles/seals.json) are public. Choose a picture by the puzzle’s ID, in code. `npm run status` prints the IDs in rotation. `npm run save:puzzles` refuses a saved puzzle whose content has changed, so a picture field in its file would mean a new ID for each one.
