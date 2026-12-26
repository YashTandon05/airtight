# Comparing the office fridge judges

**Status on 2026-12-26** — The simulated comparison ran. The paid run awaits the shared ledger and OpenAI key. No model has been selected. Live model calls so far cost $0.

One reader recorded 100 decisions across ten rules before seeing any model answers. The reader knew the goal and had tried the demo. After feedback about missing facts and vague clauses, the reader changed nine decisions across two rules. Four decisions in the revised set remain uncertain. These are development readings with limited blinding. There is no second reader to measure human disagreement.

Each model gets three fresh readings per rule. A request includes all ten cases. The same 100 decisions therefore appear three times in each model’s denominator. The [comparison](../scripts/comparison.ts) also checks those same answers against the original 100 decisions and against the 80 decisions on the eight unaffected rules. These additional comparisons require no calls.

One reader marked two paraphrase pairs equivalent. Treat changes across the six pair comparisons as exploratory until a second reader confirms the meanings for the [portfolio](decisions.md#portfolio-evidence). The report separates the number of pairs that changed from the number of individual verdicts that changed.

## What the run can cost

The [OpenAI adapter](../src/server/openai.ts) uses global, standard short-context text rates from [OpenAI pricing](https://developers.openai.com/api/docs/pricing), checked on 2026-12-26. The first two prices below are dollars per million tokens. The last two columns are **maximum reservations**, calculated with the private development inputs and the largest permitted future input.

| Model | Input | Output | 30 development calls | 40 later calls if selected |
| --- | ---: | ---: | ---: | ---: |
| `gpt-6-luna` | $0.10 | $0.50 | $0.055089 | $0.126000 |
| `gpt-6.2-sol` | $2.00 | $10.00 | $1.101552 | $2.520000 |

Together the development calls need at most **$1.156641**. Leaving $2.52 for the more expensive candidate’s holdout brings the required testing balance to **$3.676641**. The comparison checks that balance before starting. Inside the [reservation lock](../src/server/spending.ts), every comparison call must still leave the holdout amount available. Other experiments can spend from testing, so check the balance again before the holdout.

The guard counts one input token per UTF-8 byte of the serialized request, including the schema, plus 500 tokens for framing. It rejects requests over 16,000 bytes. Both models use low reasoning effort and [at most 3,000 generated tokens including reasoning](https://developers.openai.com/api/docs/guides/reasoning). [Explicit caching without breakpoints](https://developers.openai.com/api/docs/guides/prompt-caching) avoids reads and paid writes. Requests use the Responses API with storage off, no tools, no redirects and no automatic retry. The client times out after 55 seconds.

## Reproduce the checks

1. Run `npm test -- src/server/openai.test.ts scripts/comparison.test.ts` in any checkout. The [provider tests](../src/server/openai.test.ts) simulate HTTP. The [comparison tests](../scripts/comparison.test.ts) run both models with invented answers. They check an incomplete judgment, an unknown bill, a competing reservation and a balance one millionth of a dollar short. No key or shared database is needed.
2. With the private puzzle, rules and both reference files in the main checkout, run `npm run compare:judges`. This prints a plan without connecting to either service. Verify current prices and model availability before spending. Stop if the rates, processing region or request limits differ.
3. For an authorized run, set `OPENAI_API_KEY` and `DATABASE_URL` in the main checkout’s ignored `.env.local` or the command environment. Use the [one ledger for testing and play](../README.md#the-20-cap). The command cannot initialize it. Check that the OpenAI project has enough credit.
4. **Only `npm run compare:judges -- --paid` starts paid requests.** Each invocation starts a new comparison. Review any earlier incomplete run first. A timeout or unknown bill leaves its full reservation in place. An unexpected model or pricing tier stops the run. If reported usage exceeds either token bound, the ledger records the bill and the comparison stops. A retry needs a fresh reservation.

## Review the result

The command prints aggregates and writes a new directory under the main checkout’s ignored `private/comparisons/`. Keep the files private.

- `plan.json` records settings and prices before dispatch. SHA-256 fingerprints identify the [instructions](../src/server/judge.ts) and [scorer](../src/game/score.ts).
- `readings.jsonl` adds each attempt before the next request. It preserves timing, reported usage, scores, verdicts and reasons for review. The reservation UUID also serves as [OpenAI’s client request ID](https://developers.openai.com/api/reference/overview/). An uncertain charge carries that ID. Check it against verified usage before settling anything.
- `report.json` includes the [agreement, repeatability and paraphrase counts](judge-checks.md#how-to-read-the-counts). An invalid answer earns no matches. Differences count explicit conflicting verdicts separately. Latency covers dispatch through settlement, including failures. Token cost uses reported usage. The ledger rounds each charge up to a millionth of a dollar. An incomplete run has no final total.

For the decision, inspect differences that change a score or finish, especially on the verified winning rule. Check the agreed readings of setup, missing facts, refusal and vague clauses. Separate uncertain human readings from confirmed judge errors. Prefer Luna if it handles those cases adequately. If Sol is needed, document which consequential errors it avoids and what the improvement costs. If neither works, record why and keep live judging disabled. The [388 of 400 requirement](judge-checks.md#wider-beta) belongs only to the later unseen evaluation.
