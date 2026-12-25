# First build plan

The [design decisions](design.md) define the first playable version. The pilot link has no invitation code. Anyone who receives it can play, including someone who received a forwarded link. The hosting and model vendors, link distribution date and release thresholds remain open.

## One complete game first

Start with one original puzzle whose author can explain every case. Prepare five allowed and five banned targets, a verified winning rule, sample rules for the demo and human readings for judge tests. Keep the public library walkthrough as an illustration. Its missing cases make it unsuitable as a live puzzle.

Use [one Next.js project with TypeScript](adr/0006-shared-judge.md) for the browser, server and judge checks. Both live play and evaluation call the same judging function. The live path reuses the first valid judgment. Evaluation bypasses reuse without maintaining a second prompt or scoring implementation.

Postgres holds today's puzzle, judgments, guest progress, expiring results, submitted disagreements and the spending ledger. Complete the first puzzle before authoring four more. Rotate the five reviewed puzzles until new ones are ready.

## Follow one try

1. The server determines the current date in `America/Los_Angeles`. It sends the setting, goal, banned words and progress to the browser. Keep unseen cases and targets on the server.
2. A guest identifier in a browser cookie points to progress for this date. Check the rule on the server. Enforce paid request limits separately from the three scored tries, including for people who start again in a new browser.
3. Look for a valid judgment for this day's puzzle, judge version and matching rule. If two players arrive at once, coordinate one judgment. A repeated submission caused by a network retry must never spend two tries.
4. Before a paid call, reserve its maximum possible cost against the common budget. Send the judge only the setting, rule, case facts and judging instructions. Check that each of the ten cases receives exactly one valid verdict. Code compares those verdicts with the targets.
5. Save the completed try and return its score. While play continues, reveal at most one miss of each kind with reasons. Finishing unlocks the full comparison for the best rule and the optional example solution.

### If judging fails

Only a complete score spends a try. Preserve the player's previous scores if the provider fails, the response is incomplete or a further call cannot fit the budget. A player with a score can confirm surrender and finish with their best result. Keep pre-scored demo examples outside the live game. A demo example cannot earn a shareable score or reveal a friend's rule.

An unsuccessful call can still cost money. Record the charge independently of the player's try count. See the [public link examples](play-examples.md).

## Where the information goes

| Purpose | Proposed handling |
| --- | --- |
| Resume a game | Keep the guest's tries for the active Pacific date. A new browser can start fresh. |
| Share with a friend | Use a link containing an opaque identifier. Check the date on every read. Release selected wording only to a browser that finished the same daily puzzle. Keep the wording out of URLs and previews. |
| End the day | Expire the whole link at the next Pacific midnight even if cleanup is delayed. Remove temporary player wording, quotes and explanations from active game storage. A repeat gets a new date and fresh links. |
| Investigate an error | On explicit submission through “I disagree,” copy only the reported rule and relevant judgment context into review. Review a report before treating it as a reference answer. |
| Measure performance | Keep counts, timings, costs and outcomes without raw rule text or reconstructable snippets. Check logs, error reports and analytics as well as the database. |

### Before the first submission

Give players a short notice and link to the selected provider's data policy. Suggested wording follows.

> An AI service reads your rule. Leave out personal details. Airtight keeps your wording for review only if you submit an “I disagree” report.

[OpenAI's data controls](https://developers.openai.com/api/docs/guides/your-data) allow standard abuse-monitoring logs to contain inputs and outputs for up to 30 days, with exceptions. [Anthropic's API policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) also describes a 30-day window with exceptions. Airtight controls when a link expires. It cannot promise that an external provider erases all copies then.

## Testing inside the $20 cap

Keep a cumulative $20 cap with $5 for setup and testing and $15 for play. Neither allowance resets at midnight. Use one ledger across experiments and live judging. Bound the input and output of every paid call. Reserve the maximum cost atomically against both the relevant allowance and the total before sending it. Settle against actual usage and require a new reservation for any retry. Keep the reservation if billing is uncertain. If the remaining balance cannot cover the call, stop.

For example, with three cents left for play, two simultaneous requests that each need two cents cannot both proceed. A provider timeout does not release reserved funds until the charge is known. If the ledger is unavailable, make no paid calls.

For a sizing example, give each of two models the same 10 rules with three independent readings per rule. One call handles all ten cases. That is 60 calls. At the original plan's assumed 1,200 input and 1,500 output tokens per call, the estimated total is **$0.55** using the standard short-context rates for GPT-6 Luna and GPT-6.2 Sol on [OpenAI's pricing page](https://developers.openai.com/api/docs/pricing). This estimate excludes retries, setup and any extra calls. The hard stop must use a cost bound even if the average looks cheap.

Compare a small model and a stronger model using the same human readings. Select the least expensive one meeting the agreed quality bar. Use [fresh readings](judge-checks.md) for the tests. If neither passes, improve the judge or cases and check them again within the remaining allowance.

### When would another $30 help?

The additional amount is outside the current budget. Before proposing an increase, show the cost per completed game, players returning on another day and how often the cap stops genuine play. If a more expensive model is the reason, show which human-verified errors it prevents. Never raise the cap automatically.

## Build order and checks

1. Author one complete puzzle and reference readings. Replay it with fixed verdicts so the scoring, feedback and demo can be checked without spending money.
2. Add the budget guard and live judge behind the same interface. Test simultaneous submissions, partial results and a provider timeout.
3. Complete play in two guest browsers. Exercise a tie, confirmed surrender, sharing, a report, midnight expiry and the budget fallback.
4. Check 10 varied rules against 100 human decisions. Verify the public-link safeguards with concurrent requests and a nearly exhausted budget.
5. Bring the collection to five reviewed puzzles. Expand to 50 rules and 500 human decisions before wider release. Resolve the pilot link timing in Q33. Review actual disagreements and timings before automating puzzle generation.
