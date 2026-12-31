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
