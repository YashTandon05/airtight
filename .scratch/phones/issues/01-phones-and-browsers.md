# 01: Make the game hold up on phones and in browsers

**What to build:** Let players close an open demo rule. Then look for similar problems on phones and in browsers, and fix the ones that are clearly wrong. Keep a rule in the box after it scores.

**Blocked by:** None

**Status:** ready-for-human

## Acceptance criteria

- [x] Picking an open demo rule closes it.
- [x] Testers cover iPhones, Android phones, computers and failures on a private copy of the live version. Each finding is seen again on that version before it’s fixed.
- [x] Each bug in the evidence table has a test that fails on the version that was live. Changes to styles are checked by eye and with the testers’ scripts.
- [x] A rule stays in the box after it scores. **Submit rule** stays off until its words change, so a double tap can’t use a try.
- [ ] Someone tries the list below on a real phone.
- [ ] Each choice below is made or gets its own ticket.

## Verification

[What they found and what changed](../../../docs/evidence.md#phones-and-browsers).

## To try on a real phone

- Translate the page in Chrome, then write a rule.
- Write a rule with the keyboard open. Submit rule should be easy to reach.
- On an iPhone, tap **Load an example**. The page shouldn’t zoom in.
- Hold an iPhone sideways and type a banned word. The highlight should sit on the word.
- Type half a rule and pull down to refresh. The rule should still be there.
- After a score, change a word in the box and submit it.
- Leave the game open overnight. In the morning it should say that the links have expired.
- Tap **Give up** twice quickly. The question should stay open.

## Comments

- **Online since 2027-01-01.** The site runs `9cc58cd`, and [CI passed on that merge](https://github.com/YashTandon05/airtight/actions/runs/53183878125). A demo rule now [closes on the site itself](../../../docs/evidence.md#checking-the-pilot). Try the list above there. A rule you submit uses one of your real tries.
- **Decided on 2027-01-01.** The rule stays in the box after it scores, which all four testers asked for. An unsent rule stays in the browser tab’s storage so that a reload doesn’t lose it.
- **Choices that change how the game works.** These were left as they are:
  - The phone’s Back button leaves the game instead of showing the story.
  - With the keyboard open on a small Android phone, the OpenAI notice pushes **Submit rule** out of view.
  - **Copy link** is the only way to share. Phones have a share menu too.
  - After midnight, messages say to refresh but offer no button for it. A page left open for more than 25 hours blames cookies instead.
  - Once a network has used its daily limit, the page still offers **Retry submission**.
  - With the budget spent, a friend’s link still says to finish today’s puzzle.
  - Chinese, Japanese and Thai text counts as one word. “borrow’s” and “bor-row” get past the banned words.
  - A slow reading shows only **Scoring…** for up to a minute.
- **Smaller fixes.** The [main ones](../../../docs/evidence.md#phones-and-browsers) are in the evidence.
  - On phones, **Load an example** no longer zooms in or cuts off its text. Opened sections and demo scores scroll into view. A question opens at its heading, and the page behind it stays still. A closed rule no longer looks selected. Highlights should line up when an iPhone is held sideways.
  - While playing, the rule that an example replaced can be picked again. Emoji with an invisible joiner are accepted. **Scoring…** no longer gets stuck when one check gets no answer. An error from the host no longer crashes the demo.
  - When sharing, a link still opens with a full stop after it, and one that got cut off says so. After Back, the link includes the choice that the menu shows. Errors are no longer green.
  - A report that fails after its form is closed says so beside the verdict.
  - With a keyboard, an arrow key opens the examples instead of picking one, and focus moves on to the new link or the sent report. Screen readers no longer announce the counts at every letter. Windows contrast themes show the banned words and the tries left.
  - The picture has no gaps beside it on screens from 585 to 671 pixels wide. After midnight, the scores and the button below them no longer touch.
- **Left alone as too rare.** A link whose `#` was changed to `%23` gets a bare “not found” page. Redo in Safari can type the last words twice. At 320 pixels with text at 200%, long words break.
- **Tapping outside a question.** It doesn’t close it on purpose. In Safari’s engine and Firefox the same tap also presses whatever is behind it.
