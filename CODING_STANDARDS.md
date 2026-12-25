# Coding standards

Judgement calls for reviewers. `npm run check` and the pre-push hook cover the rest.

## Private puzzles and readings

- **Failures print labels.** A test that touches a private puzzle compares IDs, counts or booleans, so its failure output is safe to publish.
- **Fixtures are unrelated to private files.** Made-up rules, IDs and their order come from the practice puzzle or from nowhere. A matching ID or position can give away an answer that a text search will miss.

## Tests

- **Puzzle IDs come from the puzzle.** Test data uses `puzzle.id`, because a reworded puzzle gets a new ID.
- **Race tests go red without the lock.** Delete the lock and run `npm run test:postgres`. Embedded Postgres takes turns, and fresh connections rarely collide on the first round, so open the connections first and repeat the race.
