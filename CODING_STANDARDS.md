# Coding standards

Judgement calls for reviewers. `npm run check` and the pre-push hook cover the rest.

## Private puzzles and readings

- **Failures print labels.** A test that touches a private puzzle compares IDs, counts or booleans, so its failure output is safe to publish.
- **Fixtures are unrelated to private files.** Made-up rules, IDs and their order come from the practice puzzle or from nowhere. A matching ID or position can give away an answer that a text search will miss.

## Copied code

- **Fixes reach the original.** When a change copies code from another file and improves it, check whether the original needs the same fix.

## Tests

- **Puzzle IDs come from the puzzle.** Test data uses `puzzle.id`, because a reworded puzzle gets a new ID.
- **Concurrent requests.** After a transaction commits, check what another request can read or save before the reply arrives. Consider a daily reset in that interval. [Hold a query](tests/hold-queries.ts) to reproduce the delay.
- **Races wait on the database.** A page can say a request is further along than it is. Before a test lets a held request go, it checks what the others have saved, as [`untilWaiting`](tests/simulated-judge.ts) does.
- **Locks without SQL are listed by hand.** `npm run test:locks` finds locking SQL on its own. If anything else keeps two requests apart, such as the order of two writes, add it to [the list](scripts/test-locks.ts).
