# 16: Rotate five reviewed puzzles

**What to build:** Add four puzzles after the fridge works. A repeat gets a new date and its own demo.

**Blocked by:** 15 Verify the unlisted pilot

**Status:** ready-for-agent

## Acceptance criteria

- [ ] For each addition, check an original setting, goal, explicit banned forms, five allowed and five banned sealed targets, a verified 10/10 rule and corresponding pre-scored demo examples. Reject an incomplete puzzle from rotation.
- [ ] Run a fixed example and a winning example through each puzzle. Verify the right setting, cases, feedback and demo at each date. Keep the archive and automated puzzle generation outside this build.
- [ ] With no fresh puzzle ready, bring back a reviewed one as a new daily game. A repeated puzzle with no remaining budget still shows its own demo. Old links and prior progress stay expired.

**Decisions** · Q2–3, Q10–11, Q23–24, Q32 · ADRs 1, 5

## Comments

- **From ticket 15.** A host has no puzzle files, so [`nextPuzzle`](../../../src/server/load-puzzle.ts) opens each new day with the puzzle that `npm run save:puzzle` saved last. Rotation has to choose from every puzzle with a `saved_at` instead. The command saves one puzzle at a time, checks its cases against the seal and refuses changed content under an old ID.
