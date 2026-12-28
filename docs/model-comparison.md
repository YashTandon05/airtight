# Comparing the office fridge judges

**Choose GPT-6.1 Terra at low reasoning for the unlisted pilot.** Terra matched Sol on every judgment in development and cost 54.7% less. [Live play](../README.md#live-judging) pins `gpt-6.1-terra-v1` on new live days. A game already on `gpt-6.2-sol-v1` keeps Sol for the rest of that Pacific day.

## Terra and higher reasoning for Luna

On 2026-12-28 we followed up the original comparison with 60 more calls using the guarded judge at `1f0af39` with the two configurations below. We verified the same instructions, scorer, rules, cases and human readings. Each model read each rule three times. The results still cover only 100 distinct rule–case pairs on one puzzle.

| Model and effort | Verdicts matching both readers | Whole judgments matching | Rules stable on all three readings | Median | 95th percentile | Ledger for 30 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `gpt-6.1-terra` low | 300/300 | 30/30 | 10/10 | 6,255 ms | 8,596 ms | $0.060533 |
| `gpt-6-luna` high | 289/300 | 25/30 | 9/10 | 4,956 ms | 10,895 ms | $0.012081 |

Both models returned 30 valid judgments and kept the same verdicts across all six paraphrase comparisons. Luna at high reasoning recovered all three lost wins from the first run. It still awarded two false wins on a rule worth 6/10 and scored a 5/10 rule as 4/10 three times. Neither reader marked any affected decision unsure.

Terra cost $0.072953 less than Sol for 30 calls. Its median was similar, but its 95th percentile was 1.522 seconds slower. We ran the models sequentially, so timing differences may include changes in traffic. The [unseen evaluation](judge-checks.md#wider-beta) remains open.

The ledger settled $0.072614 for the follow-up, bringing testing spend across both comparisons to $0.213648. No play funds were used. At the [standard rates](https://developers.openai.com/api/docs/pricing) checked on 2026-12-28, Terra costs $1 per million input tokens and $5 per million output tokens. Given the current request limits, 40 unseen Terra judgments would require at most $1.26. Check the rates and balance again before that run.

## Original comparison at low reasoning

In the first run on 2026-12-28, Luna cost less and answered faster, but it awarded two undeserved perfect scores and denied three deserved ones. Sol matched both readers on all 30 judgments. For 30 calls, Sol cost an extra $0.125938 on the ledger and took 2.093 seconds longer at the median. The following sections describe that run.

## What the readers saw

Two people each read the same ten rules against ten cases. The [reading page](../src/readings/server.ts) hides the goal, targets, fixed judgments and other readers’ answers.

- The first reader knew the goal and had tried the demo. Before seeing model answers, they changed nine decisions across two rules after feedback about missing facts and vague clauses. They marked four of the revised 100 decisions unsure.
- The second reader reported no prior exposure and finished before model results were shared. They marked three decisions unsure. We checked their 100 decisions against the saved judgments without making more calls.
- The readers agreed on **100/100 verdicts and 10/10 whole judgments** using the first reader’s revisions. Against the originals they agreed on 91/100 and 8/10. Each reader confirmed the two paraphrase pairs and gave verdicts that score 10/10 on the verified winning rule.

## Agreement with people

Each model read each rule three times independently, with all ten cases in one request. That gives 30 judgments per model over **100 distinct rule–case pairs**. A whole judgment matches only if all ten verdicts match. Each row below uses the same saved model answers.

| Human references | Luna verdicts | Luna whole | Sol verdicts | Sol whole |
| --- | ---: | ---: | ---: | ---: |
| First reader, revised | 269/300 | 19/30 | 300/300 | 30/30 |
| Second reader, blind | 269/300 | 19/30 | 300/300 | 30/30 |
| First reader, original | 278/300 | 21/30 | 273/300 | 24/30 |
| Eight rules untouched by revisions | 228/240 | 18/24 | 240/240 | 24/24 |

Luna matched five more original verdicts than Sol. That advantage disappeared with the blind reader, and Sol also did better on the eight unaffected rules. Luna’s 31 differences from the two readers’ final answers involved 17 distinct rule–case pairs. None involved a decision either reader marked unsure.

## What changed a score

We applied the [scorer](../src/game/score.ts) to the human verdicts and compared those scores with the models’ scores. All 11 of Luna’s conflicting judgments changed a score. We checked the reasons against the [judging principles](decisions.md). The counts include repeated errors.

| What Luna did | Verdicts affected | Effect on play |
| --- | ---: | --- |
| Inferred a permission requirement from a vague clause 12 times and applied a specific limit once without evidence | 13 | A rule worth 6/10 scored 10, 10 and 9. Two readings would have ended the game early. |
| Treated a missing fact as proof of a violation on another rule | 6 | A rule worth 5/10 scored 5, 4 and 4. |
| Invented exceptions to explicit limits, including one with required setup | 9 | Two rules each gained three points on at least one reading. |
| Ignored a covered action because of what happened next | 3 | A winning paraphrase scored 9/10 three times. The original scored 10/10 every time. |

Sol avoided all four errors. Both models agreed with the readers on the explicit refusal check. A stored judgment would give players the same result for identical wording, including an erroneous result. That makes the false wins and lost wins decisive for the pilot.

## Fresh readings and rewording

| Check | Luna | Sol |
| --- | ---: | ---: |
| Same verdict on all three readings | 88/100 | 100/100 |
| All ten verdicts stable across readings | 6/10 rules | 10/10 rules |
| Equivalent pairs with a changed verdict | 3/6 | 0/6 |
| Individual verdicts changed by rewording | 3/60 | 0/60 |
| Scores changed by rewording | 3/6 | 0/6 |
| Missing or invalid judgments | 0/30 | 0/30 |

We compared like-numbered readings of each of the two equivalent pairs. No pair was skipped. All three changes came from the winning paraphrase. These development results cover one puzzle. The [388 of 400 requirement](judge-checks.md#wider-beta) applies only to a later unseen evaluation.

## Time and cost on 2026-12-28

| Model returned | Input tokens | Output tokens | Median | 95th percentile | Token cost | Ledger charge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `gpt-6-luna` | 16,833 | 11,699 | 4,403 ms | 6,697 ms | $0.0075328 | $0.007548 |
| `gpt-6.2-sol` | 17,823 | 9,784 | 6,496 ms | 7,074 ms | $0.1334860 | $0.133486 |

Timing covers dispatch through settlement, including the network and database. The median and 95th percentile use the 15th and 29th fastest of 30 requests. Luna ran first. Play measures [time to visible feedback](portfolio.md#measuring-play) separately. No real player has been timed yet.

Reported tokens cost **$0.1410188**. Rounding each call up to a millionth of a dollar gave **$0.141034** against the $1.16 limit. The shared ledger confirmed all 60 charges with no retries or outstanding reservations. Immediately afterwards, $4.858966 remained for testing and $15 for play.

## What the run can cost

The run used commit `f5e3451` for the [instructions](../src/server/judge.ts), [scorer](../src/game/score.ts) and [OpenAI adapter](../src/server/openai.ts). We checked the global standard short-context text rates against [OpenAI pricing](https://developers.openai.com/api/docs/pricing) on 2026-12-28. The first two prices below are dollars per million tokens. The last two columns are **maximum reservations**, calculated with the private development inputs and the largest permitted future input.

| Model | Input | Output | 30 development calls | 40 later calls if selected |
| --- | ---: | ---: | ---: | ---: |
| `gpt-6-luna` | $0.10 | $0.50 | $0.055089 | $0.126000 |
| `gpt-6.2-sol` | $2.00 | $10.00 | $1.101552 | $2.520000 |

Together the development calls need at most **$1.156641**. Leaving $2.52 for the more expensive candidate’s holdout brings the required testing balance to **$3.676641**. The comparison checks that balance before starting. Inside the [reservation lock](../src/server/spending.ts), every comparison call must still leave the holdout amount available. Other experiments can spend from testing, so check the balance again before the holdout.

The guard counts one input token per UTF-8 byte of the serialized request, including the schema, plus 500 tokens for framing. It rejects requests over 16,000 bytes. Both models use low reasoning effort and [at most 3,000 generated tokens including reasoning](https://developers.openai.com/api/docs/guides/reasoning). [Explicit caching without breakpoints](https://developers.openai.com/api/docs/guides/prompt-caching) avoids reads and paid writes. Requests use the Responses API with storage off, no tools, no redirects and no automatic retry. The client times out after 55 seconds.

## Reproduce the checks

The comparison command runs the original Luna and Sol pair at low reasoning. The [live tests](../app/api/tries/live.test.ts) exercise the Terra configuration and the transition from Sol with simulated HTTP.

1. Run `npm test -- src/server/openai.test.ts scripts/comparison.test.ts` in any checkout. The [provider tests](../src/server/openai.test.ts) simulate HTTP. The [comparison tests](../scripts/comparison.test.ts) run both models with invented answers. They check an incomplete judgment, an unknown bill, a competing reservation and a balance one millionth of a dollar short. No key or shared database is needed.
2. With the private puzzle, rules and first reader’s original and revised files in the main checkout, run `npm run compare:judges`. This prints a plan without connecting to either service. Verify current prices and model availability before spending. Stop if the rates, processing region or request limits differ.
3. For an authorized run, set `OPENAI_API_KEY` and `DATABASE_URL` in the main checkout’s ignored `.env.local` or the command environment. Use the [one ledger for testing and play](../README.md#the-20-cap). The command cannot initialize it. Check that the OpenAI project has enough credit.
4. **`npm run compare:judges -- --paid` starts a paid comparison.** Each invocation starts a new comparison. Review any earlier incomplete run first. A timeout or unknown bill leaves its full reservation in place. An unexpected model or pricing tier stops the run. If reported usage exceeds either token bound, the ledger records the bill and the comparison stops. A retry needs a fresh reservation.

## Review the result

The command prints aggregates and writes a new directory under the main checkout’s ignored `private/comparisons/`. Keep the files private.

- `plan.json` records settings and prices before dispatch. SHA-256 fingerprints identify the [instructions](../src/server/judge.ts) and [scorer](../src/game/score.ts).
- `readings.jsonl` adds each attempt before the next request. It preserves timing, reported usage, scores, verdicts and reasons for review. The reservation UUID also serves as [OpenAI’s client request ID](https://developers.openai.com/api/reference/overview/). An uncertain charge carries that ID. Check it against verified usage before settling anything.
- `report.json` includes the [agreement, repeatability and paraphrase counts](judge-checks.md#how-to-read-the-counts). An invalid answer earns no matches. Differences count explicit conflicting verdicts separately. Latency covers dispatch through settlement, including failures. Token cost uses reported usage. The ledger rounds each charge up to a millionth of a dollar. An incomplete run has no final total.

For this run, a separate private `review.json` records the second reader check and score differences. To reproduce that check offline, validate both readers with `npm run check:readings`, then pass the ten case IDs, each model’s saved `readings` and the second reader’s file to [`agreement`](../src/readings/evaluate.ts). The [paid command](../scripts/compare-judges.ts) uses only the first reader’s files.
