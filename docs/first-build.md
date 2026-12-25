# Airtight implementation specification

Build one end-to-end daily puzzle first. A player writes a short rule, discovers what slipped through or got blocked, then improves the rule and compares results with a friend. The portfolio should demonstrate how reliably the AI reads those rules.

The [40 decisions](decisions.md) establish product behavior. The technical details below describe how to implement it. The [play examples](play-examples.md) and [judge checks](judge-checks.md) give concrete acceptance tests.

## First playable puzzle

**The office fridge.** Protect individual lunches while allowing people to share food. Use the office fridge to test both sides of the goal. A blanket ban on taking a colleague's food also blocks a lunch that colleague explicitly offered.

Prepare an original setting, a player-facing goal, explicit banned forms, ten sealed cases with five allowed and five banned targets, a verified 10/10 rule and pre-scored demo examples. Keep the targets, unseen cases and winning rule private during play. The earlier manual walkthroughs are examples only. This puzzle needs its own reviewed cases.

Use illustrations that change with the daily subject while keeping Airtight recognizable across settings. Defer detailed branding to a separate Impeccable session. Finish the first puzzle before authoring four more. Rotate the five reviewed puzzles until new ones are ready. Accounts, an archive, monetization and automated puzzle generation are outside the first build.

## Architecture

| Responsibility | First build |
| --- | --- |
| Browser and server | [One Next.js and TypeScript project](adr/0006-shared-judge.md) on Vercel. Use the same word checks in the browser and on the server. |
| Shared state | Neon Postgres for puzzles, dated games, progress, judgments, submissions, expiring links, reports and spending. |
| Judge | Compare a small and a stronger OpenAI model. Use one judge version throughout a daily puzzle. Live play and tests share validation and scoring. Fresh tests bypass saved judgments. |
| Pilot | Unlisted and accessible to anyone with the link. No invitation code or account. Apply request limits separately from the three scored tries. |

Keep these identities separate. A dated game is one appearance of a puzzle. A judgment belongs to the date, puzzle, judge version and rule. A submission belongs to one player's deliberate action. A scored try points to both a submission and a judgment. This lets different tries reuse a judgment without merging their histories.

## What the player sees

1. **Play.** Show today's setting, goal, banned words, remaining tries and a brief AI notice. Highlight banned forms and update the word count as the player types. Allow at most 15 words and 120 characters. Split hyphens, slashes and letter–digit boundaries in either direction. Count “atleast” as two words. Match listed forms as whole words.
2. **Revise.** Show the score out of ten and a reason for at most one miss in each direction. After one scored try the player may confirm giving up the rest. Canceling leaves the game untouched.
3. **Finish.** End on a perfect score, a third scored try or confirmed surrender. Show how the best rule did on all ten cases and offer a separate reveal of a verified winning rule.
4. **Share.** Show the scores in order and highlight the best. If the sender chooses to include a rule, let them select any tied best rule. Reveal it only after the recipient finishes the same daily game. A different browser starts fresh.
5. **Report.** Let the player explicitly send a disputed verdict for review. Keep issued scores unchanged. Use confirmed mistakes to improve future games.

## Follow one try

1. Determine the date in `America/Los_Angeles` when the server accepts a submission. Bind the guest's progress to that date. Reject a stale page's rule for the wrong puzzle before making a paid call.
2. Give each deliberate submission a unique identifier. A delivery retry reuses that identifier and its original result. Check remaining tries, completion state, input limits, banned forms and safety before judging.
3. Reuse the first valid judgment for matching wording on this puzzle. Coordinate simultaneous requests for the same rule. Deliberately submitting it again spends another try when scored, even if no new call is needed.
4. Before any paid call, reserve its maximum possible cost. Send the judge the setting, player's rule, case facts and general judging instructions. Keep the goal and targets out of the request. Require one allowed or banned verdict per case ID with supporting reasons. Code awards one point for each match against the targets.
5. Record the score once for this submission. Serialize changes to the player's progress so concurrent requests cannot create a fourth try. Return only the feedback the player has unlocked.

### At midnight Pacific

Everyone gets the new daily game at the same instant. Expire the previous day's links, even on days when a puzzle repeats. If a score from a previously accepted submission arrives late, show the score once to the submitting player. Give it no new link, no access to expired results and no effect on today's tries. Keep the outstanding cost reservation until billing is settled.

### If judging fails

Only a complete score spends a try. Preserve the player's previous scores if the provider fails, the response is incomplete or a further call cannot fit the budget. A player with a score can confirm surrender and finish with their best result. Keep pre-scored demo examples outside the live game. A demo example cannot earn a shareable score or reveal a friend's rule.

An unsuccessful call can still cost money. Record the charge independently of the player's try count. See the [public link examples](play-examples.md).

## Where the information goes

| Purpose | Handling |
| --- | --- |
| Resume a game | Keep the guest's tries for the active Pacific date. A new browser can start fresh. |
| Share with a friend | Use a link containing an opaque identifier. Check the date on every read. Release selected wording only to a browser that finished the same daily puzzle. Keep the wording out of URLs and previews. |
| End the day | Expire the whole link at the next Pacific midnight even if cleanup is delayed. Remove temporary player wording, quotes and explanations from active game storage. A repeat gets a new date and fresh links. |
| Investigate an error | On explicit submission through “I disagree,” copy only the reported rule and relevant judgment context into review. Review a report before treating it as a reference answer. |
| Measure performance | Keep counts, timings, costs and outcomes without raw rule text or reconstructable snippets. Check logs, error reports and analytics as well as the database. |

### Before the first submission

Give players a short notice and link to the provider's data policy. Suggested wording follows.

> OpenAI reads your rule. Leave out personal details. Airtight keeps your wording for review only if you submit an “I disagree” report.

[OpenAI's data controls](https://developers.openai.com/api/docs/guides/your-data) allow standard abuse-monitoring logs to contain inputs and outputs for up to 30 days, with exceptions. Airtight controls when a link expires. It cannot promise that an external provider erases all copies then.

## Testing inside the $20 cap

Keep a cumulative $20 cap with $5 for setup and testing and $15 for play. Neither allowance resets at midnight. Use one ledger across experiments and live judging. Bound the input and output of every paid call. Reserve the maximum cost atomically against both the relevant allowance and the total before sending it. Settle against actual usage and require a new reservation for any retry. Keep the reservation if billing is uncertain. If the remaining balance cannot cover the call, stop.

For example, with three cents left for play, two simultaneous requests that each need two cents cannot both proceed. A provider timeout does not release reserved funds until the charge is known. If the ledger is unavailable, make no paid calls.

For a sizing example, give each of two models the same 10 rules with three independent readings per rule. One call handles all ten cases. That is 60 calls. At the original plan's assumed 1,200 input and 1,500 output tokens per call, the estimated total is **$0.55** using the standard short-context rates for GPT-6 Luna and GPT-6.2 Sol on [OpenAI's pricing page](https://developers.openai.com/api/docs/pricing). This estimate excludes retries, setup and any extra calls. The hard stop must use a cost bound even if the average looks cheap.

Compare the two models using the same initial human readings. Prefer the less expensive model if it performs well enough. Freeze the candidate before the [independent evaluation](judge-checks.md). If it falls short, keep the pilot unlisted and diagnose the failures within the remaining allowance.

### When would another $30 help?

The additional amount is outside the current budget. Before proposing an increase, show the cost per completed game, players returning on another day and how often the cap stops genuine play. If a more expensive model is the reason, show which human-verified errors it prevents. Never raise the cap automatically.

## Build order and checks

1. Author one complete puzzle and reference readings. Replay it with fixed verdicts so the scoring, feedback and demo can be checked without spending money.
2. Add the budget guard and live judge behind the same interface. Test simultaneous submissions, partial results and a provider timeout.
3. Complete play in two guest browsers. Exercise a tie, confirmed surrender, sharing, a report, midnight expiry and the budget fallback.
4. **Unlisted pilot.** Check 10 varied rules against 100 human decisions. Verify concurrent requests and a nearly exhausted budget. Share the unlisted public link after these checks.
5. **Wider beta.** Bring the collection to five reviewed puzzles. Add 40 fresh rules, bringing the total to 500 human decisions. Promote widely only after at least 388 of the 400 unseen decisions match human readings, the beta label is visible and the public error examples are ready. Use authored examples for publication and protect player wording.
