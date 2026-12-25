# 01: Replay one office fridge rule

**What to build:** Choose a pre-scored example and see the score with one reason for each kind of miss.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [x] One Next.js and TypeScript project opens without a provider key. Show the original fridge setting, goal, explicit banned forms and a labeled demo. Players can choose a pre-scored example. Keep scoring on the server.
- [x] Author and check ten original cases about protecting individual lunches and allowing sharing. Five targets are allowed and five banned. Include an explicitly offered lunch. Seal the cases before evaluating rules.
- [x] Use a fixed judgment with a reason and exactly one allowed or banned verdict per case ID. Reordering verdicts preserves the result. Missing, repeated, unknown or invalid answers cannot produce a score.
- [x] Code awards one point per target match. Test the worked example independently of puzzle authorship. Two actions allowed in error and one banned in error yield 7/10 with one reason in each direction. A one-sided 5/10 shows only one reason.
- [x] Check a valid winning example privately against all ten cases. Keep targets, undisclosed cases and the winning rule out of the page, initial demo response and client assets. Keep live puzzle data private if the repo becomes public. Demo actions spend no money, create no try and unlock no shared rule.

**Decisions** · Q3, Q6–7, Q12, Q35 · ADRs 1, 3, 6

## Comments

Implemented on 2026-12-25.

- The fridge puzzle lives in the ignored `private/puzzles/office-fridge.json`. `puzzles/seals.json` holds a salted hash of its cases, committed before any rule or reading was written. `npm run check:private` checks the seal, the winning rule and that neither public files nor Git history contain the private text.
- An agent wrote the cases and the fixed readings. No person has reviewed them. Ticket 02 supplies the human readings, so its reader should avoid opening the private file.
- `checkPuzzle` refuses a demo example that scores 10, because the page lists every example rule. The perfect demo example in `docs/play-examples.md` would need a deliberate reveal.
- Word limits and banned forms were checked by hand for the authored rules. Ticket 03 adds the counter.
- Review found two sealed cases that leave a small fact to ordinary reading. They stay sealed as written. `private/notes.md` names them and says what to do if the ticket 02 reader disagrees.
