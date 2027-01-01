# 17: Give Airtight its illustrated identity

**What to build:** Use Impeccable later to keep Airtight recognizable as the daily subject changes.

**Blocked by:** 15 Verify the unlisted pilot

**Status:** done

## Acceptance criteria

- [x] Carry a consistent Airtight identity through play, revision, finish, sharing and the separate demo. Change the illustration with the puzzle without exposing hidden cases or a solution.
- [x] Check the fridge and a second subject at narrow and wide sizes. Banned forms, word count, remaining tries, reasons, share permissions and demo status remain readable and usable.
- [x] Verify the same game behavior and privacy boundaries with the illustrated experience. No dedicated design work is part of the initial fixed replay.

**Decisions** · Q34–35

## Verification

Each new day opens on the illustrated goal. **Write a rule** shows every banned form. A pending reading or a score takes the player straight back to their game. The [scenes](../../../app/art/illustration.ts) use the public puzzle ID and ship with the app.

Checked the fridge and café from 320 to 1440 pixels, including light and dark themes. All five daily subjects loaded the expected illustration and the complete list of banned forms. The [practice screenshots](../../../README.md#airtight) show a revision from 7/10 to 9/10.

`npm run check` and `npm run check:private` passed locally. The [daily reset test](../../../tests/browser-play.test.ts) uses one browser across Pacific midnight. The [production check](../../../tests/build.test.ts) searches the served artwork for private wording. The pilot rehearsal used simulated readings.

## Standards

Fixed pale text on a tied best result in dark mode and restored tabular score digits. The reviewer also flagged a repeated temporary puzzle setup. Ticket 16 removes the older setup, so the combined code keeps just one.

## Spec

The review found the same contrast issue. The [sharing test](../../../tests/browser-sharing.test.ts) opens the feedback on a second tied best and switches themes. The lowest measured text contrast on the yellow result was 4.77 to 1 after the fix.

## Comments

- **From ticket 15.** Vercel gets only the files that [`.vercelignore`](../../../.vercelignore) lists. If the illustrations need a new folder such as `public/`, add it there. A local build won't notice that it's missing.
- **From ticket 16.** The daily subjects are an office fridge, a bakery line, a mystery series, a hotel pool and a night train. Only their [names](../../../puzzles/seals.json) are public. Choose a picture by the puzzle’s ID, in code. `npm run status` prints the IDs in rotation. `npm run save:puzzles` refuses a saved puzzle whose content has changed, so a picture field in its file would mean a new ID for each one.
- **The setting shows while you write.** Since 2027-01-01 the rule page has it above the goal, because a good rule can depend on a fact in it. The story still keeps it folded. With any of the six puzzles, the whole editor fits on the first screen of a phone 390 pixels wide and 664 tall. [CI passed on the merge `6e79f97`](https://github.com/YashTandon05/airtight/actions/runs/53137954541).
- **Dot and Cross.** Two pencils cross the t’s in the [wordmark](../../../app/masthead.tsx). A pencil crosses the A in the [tab icon](../../../app/icon.svg). The full name fits beside How to play from 320 to 1440 pixels in both themes, with the guide open or closed. The [practice screenshots](../../../README.md#airtight) show the new lettering.
- **Online since 2027-01-01.** [CI passed on the Dot and Cross merge `c6250a4`](https://github.com/YashTandon05/airtight/actions/runs/53190308032). The unlisted site served the new wordmark and the matching tab icon. Checking both took no tries.
