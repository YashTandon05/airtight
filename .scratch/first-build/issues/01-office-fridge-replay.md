# 01: Replay one office fridge rule

**What to build:** Choose a pre-scored example and see the score with one reason for each kind of miss.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

- [ ] One Next.js and TypeScript project opens without a provider key. Show the original fridge setting, goal, explicit banned forms and a labeled demo. Players can choose a pre-scored example. Keep scoring on the server.
- [ ] Author and check ten original cases about protecting individual lunches and allowing sharing. Five targets are allowed and five banned. Include an explicitly offered lunch. Seal the cases before evaluating rules.
- [ ] Use a fixed judgment with a reason and exactly one allowed or banned verdict per case ID. Reordering verdicts preserves the result. Missing, repeated, unknown or invalid answers cannot produce a score.
- [ ] Code awards one point per target match. Test the worked example independently of puzzle authorship. Two actions allowed in error and one banned in error yield 7/10 with one reason in each direction. A one-sided 5/10 shows only one reason.
- [ ] Check a valid winning example privately against all ten cases. Keep targets, undisclosed cases and the winning rule out of the page, initial demo response and client assets. Keep live puzzle data private if the repo becomes public. Demo actions spend no money, create no try and unlock no shared rule.

**Decisions** · Q3, Q6–7, Q12, Q35 · ADRs 1, 3, 6
