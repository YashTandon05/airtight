# 03: Submit and resume a first try

**What to build:** Type a rule, see live checks, earn one fixed score in local play and recover it after refreshing.

**Blocked by:** 01 Replay one office fridge rule

**Status:** ready-for-agent

## Acceptance criteria

- [x] Open the single daily puzzle without an account. Show the goal, banned forms and three tries. Count words and highlight listed whole forms as the player types. Disclose fixed readings in local play.
- [x] Use identical browser and server checks. “no-bags/no-naps” and “atleast 50mins” each count as four words, “desk2” as two. Banning “short” leaves “shortbread” valid. Explicitly listed “studying” is rejected.
- [x] A valid 15-word, 120-character rule passes both limits. Reject 16 words, 121 characters, listed forms, unsafe requests and stale puzzle submissions even if the browser is bypassed. Reject before judging or spending a try.
- [x] Use Postgres for puzzles, dated games and guest progress. The server binds acceptance to today in America/Los_Angeles. Track the submission separately from its judgment and scored try. Local play can score only a matching fixed rule. Unrecognized wording receives no fabricated score.
- [x] A 7/10 try leaves two tries. Restoring the browser shows its history and limited feedback, while another browser starts fresh. No external model is required.

**Decisions** · Q6–7, Q19, Q23, Q26, Q31, Q36 · ADRs 3, 6

## Comments

Implemented on 2026-12-25.

- [Shared checks](../../../src/game/rule.test.ts) count Unicode code points for the character limit, keep contractions together and match whole listed forms without regard to case. Local play scores only exact fixed wording.
- [Submission checks](../../../app/api/tries/route.test.ts) cover direct requests, the Pacific date, limited feedback and separate guest histories. The server rejects malformed, cross-origin and oversized requests. It accepts only plain text and trusts no score or guest identity from the JSON body.
- Verified the practice puzzle by typing in desktop and narrow browser views against PostgreSQL 17. A 7/10 score survived refresh, a separate profile started with three tries and two requests racing for the last try produced only one score.
- Added a 7/10 example to the ignored office fridge pack without changing the sealed cases. Verified the result and both reasons survive a local server restart with embedded Postgres. This authored reading is separate from ticket 02's human evidence.
- [Portfolio evidence](../../../docs/portfolio.md#saving-a-try) includes the first submission and refresh. The combined item stays open for tickets 04 and 05.
- Review caught two first submissions splitting one browser’s history. The page now sets a guest cookie before submission. Production checks cover both tabs and the rule checks accept plain-text numeric comparisons at both limits.
