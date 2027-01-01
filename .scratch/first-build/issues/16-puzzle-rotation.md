# 16: Rotate five reviewed puzzles

**What to build:** Add four puzzles after the fridge works. A repeat gets a new date and its own demo.

**Blocked by:** 15 Verify the unlisted pilot

**Status:** ready-for-human

## Acceptance criteria

- [ ] For each addition, check an original setting, goal, explicit banned forms, five allowed and five banned sealed targets, a verified 10/10 rule and corresponding pre-scored demo examples. Reject an incomplete puzzle from rotation.
  - **A person’s review of the series, pool and train is left.** They approved the bakery on 2027-01-01. Everything else in this item is [checked](../../../docs/evidence.md#rotating-puzzles), and [the save command](../../../scripts/save-puzzles.test.ts) refuses an unfinished puzzle.
- [x] Run a fixed example and a winning example through each puzzle. Verify the right setting, cases, feedback and demo at each date. Keep the archive and automated puzzle generation outside this build.
  - The [page tests](../../../app/page.test.ts) give each puzzle two days and play both examples on each. The [production check](../../../tests/build.test.ts) serves every puzzle from the built site.
- [x] With no fresh puzzle ready, bring back a reviewed one as a new daily game. A repeated puzzle with no remaining budget still shows its own demo. Old links and prior progress stay expired.
  - The [rotation tests](../../../src/server/rotation.test.ts) check who comes back and when. The page tests check the demo without money, the old links and the old progress.

**Decisions** · Q2–3, Q10–11, Q23–24, Q32 · ADRs 1, 5

## Comments

- **From ticket 15.** A host has no puzzle files, so [`nextPuzzle`](../../../src/server/rotation.ts) opens each new day with the puzzle that `npm run save:puzzle` saved last. Rotation has to choose from every puzzle with a `saved_at` instead. The command saves one puzzle at a time, checks its cases against the seal and refuses changed content under an old ID.
- **What changed.** That comment is done. Each new day opens with the [next puzzle in rotation](../../../src/server/rotation.ts). `npm run save:puzzles` replaces `save:puzzle`. It puts the puzzles named in [`reviewed.json`](../../../puzzles/reviewed.json) in rotation and takes any others out. `npm run status` lists them in order.
- **Who wrote the puzzles.** An agent wrote the bakery, series, pool and train puzzles, and [a second agent read them](../../../docs/evidence.md#rotating-puzzles) without the answers. They’re in the main checkout’s `private/puzzles/`, with notes in `private/notes.md`. Both give the answers away. By the author’s own reading, each puzzle has an obvious first rule that scores 8 or more, so they may be too easy.
- **How to review one.** Play it before you open its file. In the main checkout, start it by itself in PowerShell. This costs nothing and leaves the saved game alone.

  ```powershell
  $env:AIRTIGHT_PUZZLE_FILE="private/puzzles/night-train.json"; $env:AIRTIGHT_PGDATA="memory://"; npm run dev
  ```

  1. Write down the rule you’d submit before you look at the demo. This game can’t score it, because nobody has read it yet.
  2. Load an example, submit it and choose **Give up**. You’ll see all ten cases and what the goal calls for in each.
  3. Check that you agree with every goal, and work out how your own rule would have done.
  4. If you agree, add its name, such as `night-train`, to `reviewed.json`. If you don’t, leave it out. A changed case needs a new seal and another review.
  5. Close that PowerShell window before you start another game, because it keeps both settings.
- **Online since 2026-12-31.** The [pilot check](../../../docs/evidence.md#checking-the-pilot) passed there with `e486f81`. The fridge was alone in rotation until the bakery joined it on 2027-01-01. After you add a name to `reviewed.json`, run `npm run save:puzzles`. The site doesn’t need another deployment, because it already has all five pictures.
- **First plays, 2027-01-01.** A person wrote rules for all four puzzles without seeing the answers, and an agent scored them by reading the cases. They agreed with all ten of the bakery’s goals. The other three still need their answer. They couldn’t tell what the train’s goal meant, so its private file now says it more plainly. Its cases and seal are the same, and it keeps its ID because no day has used it.
- **When this is done.** Once a person has reviewed all four, tick the first item and set the status to `done`. [Ticket 18](18-unseen-readings.md) needs readers who haven’t played them.

## Standards

Review of `b319cd8` to `7578823` against `caa2ad8` found three broken rules, seven statements that weren’t true and six suggestions. All but one were fixed.

- The production check could have printed part of a broken private file. It now uses [the function that only names it](../../../src/server/load-puzzle.ts).
- One of the public test puzzles kept the practice puzzle’s ID with different content, and another test made up an ID.
- The page test for private puzzles passed on machines that have none. It now leaves them out.
- `check:logs` skipped puzzles that were saved but hadn’t had a day.
- The rest covered old statements, copied code and names. `save:puzzles` and `check:private` still word a broken seal differently, because each one reports it in its own way.

## Spec

The same review found seven problems and no extra scope. All were fixed.

- The README would have put all four new puzzles online, because every one of them has a seal. Only the ones in `reviewed.json` go now.
- After the upgrade, the fridge would have counted as fresh and come back first. [The schema](../../../src/server/schema.sql) now names it on the days it already had.
- A checkout without the private files could have put the practice puzzle online, whose answers are public. It now refuses.
- The README saved the puzzles before it deployed the version that takes turns.
- The page tests never looked at the reasons, and an unfinished puzzle was refused without naming its file.

The most serious finding in both was that unreviewed puzzles could have gone online.
