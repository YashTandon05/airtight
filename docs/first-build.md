# First build proposal

This is the working proposal for [round 5](design.md). The first four rounds define the behavior to preserve. No framework, model, vendor or pilot access policy has been selected yet.

## One complete game first

Start with one original puzzle whose author can explain every case. Prepare five allowed and five banned targets, a verified winning rule, sample rules for the demo and human readings for judge tests. Keep the public library walkthrough as an illustration. Its missing cases make it unsuitable as a live puzzle.

Use one Next.js project with TypeScript for the browser, server and judge checks. Both live play and evaluation would call the same judging function. The live path can reuse the first valid judgment. Evaluation can bypass reuse without maintaining a second prompt or scoring implementation.

Postgres would keep the state shared across browsers, including today's puzzle, judgments, tries, expiring results and the spending ledger. A separate Python service would make sense if the chosen judge requires Python. Offline analysis can also consume statistics without running another web service.

## Follow one try

1. The server determines the current date in `America/Los_Angeles`. It sends the setting, goal, banned words and progress to the browser. Keep unseen cases and targets on the server.
2. A guest identifier in a browser cookie points to progress for this date. Verify limits and rule wording on the server. Keep the pilot access check and limits on paid requests independent of the three tries.
3. Look for a valid judgment for this day's puzzle, judge version and matching rule. If two players arrive at once, coordinate one judgment. A repeated submission caused by a network retry must never spend two tries.
4. Before a paid call, reserve its maximum possible cost against the common budget. Send the judge only the setting, rule, case facts and judging instructions. Check that each of the ten cases receives exactly one valid verdict. Code compares those verdicts with the targets.
5. Save the completed try and return its score. While play continues, reveal at most one miss of each kind with reasons. Finishing unlocks the full comparison for the best rule and the optional example solution.

## Where the information goes

| Purpose | Proposed handling |
| --- | --- |
| Resume a game | Keep the guest's tries for the active Pacific date. A new browser can start fresh. |
| Share with a friend | Use a link containing an opaque identifier. Check the date on every read. Release selected wording only to a browser that finished the same daily puzzle. Keep the wording out of URLs and previews. |
| End the day | Expire the whole link at the next Pacific midnight even if cleanup is delayed. Remove temporary player wording, quotes and explanations from active game storage. A repeat gets a new date and fresh links. |
| Investigate an error | On explicit submission through “I disagree,” copy only the reported rule and relevant judgment context into review. Review a report before treating it as a reference answer. |
| Measure performance | Keep counts, timings, costs and outcomes without raw rule text or reconstructable snippets. Check logs, error reports and analytics as well as the database. |

Before using a hosted judge, decide whether its retention terms fit the game. [OpenAI's data controls](https://developers.openai.com/api/docs/guides/your-data) allow standard abuse-monitoring logs to contain inputs and outputs for up to 30 days, with exceptions. [Anthropic's API policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) also describes a 30-day window with exceptions. Airtight controls when a link expires. It cannot promise that an external provider erases all copies then.

## Testing inside the $20 cap

The proposed split is at most $5 for setup and testing, leaving $15 for play. Use one ledger across experiments and live judging. Bound the input and output of every paid call. Reserve enough for a single call before sending it, settle against actual usage, and require a new reservation for any retry. Keep the reservation if billing is uncertain. If the remaining balance cannot cover the call, stop.

For a sizing example, give each of two models the same 10 rules with three independent readings per rule. One call handles all ten cases. That is 60 calls. At the original plan's assumed 1,200 input and 1,500 output tokens per call, the estimated total is **$0.55** using the standard short-context rates for GPT-6 Luna and GPT-6.2 Sol on [OpenAI's pricing page](https://developers.openai.com/api/docs/pricing). This estimate excludes retries, setup and any extra calls. The hard stop must use a cost bound even if the average looks cheap.

Use [fresh readings](judge-checks.md) to measure human agreement, repeated verdicts and paraphrases. Ten rules are useful for catching obvious failures. Reserve unseen rules for a larger evaluation before making public claims. A pilot should use one judge version for the day.

## Suggested build order

1. Author one complete puzzle and reference readings. Replay it with fixed verdicts so the scoring, feedback and demo can be checked without spending money.
2. Add the budget guard and live judge behind the same interface. Test simultaneous submissions, partial results and a provider timeout.
3. Complete play in two guest browsers. Exercise a tie, confirmed surrender, sharing, a report, midnight expiry and the budget fallback.
4. Prepare five reviewed puzzles in total and run a small pilot. Review actual disagreements and timings before scaling the evaluation or automating puzzle generation.
