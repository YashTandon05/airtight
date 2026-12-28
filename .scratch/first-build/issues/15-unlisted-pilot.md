# 15: Verify the unlisted pilot

**What to build:** Run two browsers through the fridge on Vercel and Neon before distributing a link.

**Blocked by:** 10 Cross Pacific midnight safely · 14 Measure real play without rule text

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Verify an unlisted deployment accepts anyone with the link, without accounts or invitation codes. Confirm the 100 human checks and the two-model comparison have evidence, with one pinned candidate.
- [ ] Play through two independent guest browsers. Exercise retries, simultaneous identical wording, a race for the last try, a tie, canceled and confirmed surrender, a friend’s gated reveal and a separate disagreement.
- [ ] Exercise a nearly depleted allowance, provider failure, demo fallback, midnight expiry and a late result with controlled conditions. Verify the cumulative ledger and privacy checks without draining real balances.
- [ ] Record a go or hold decision with reproducible results. Only a passing build is eligible to share as an unlisted pilot. Distribution is a separate action.

**Decisions** · Q4, Q26–33, Q37–38, Q40 · ADRs 1–6

## Comments

- **From ticket 09.** Two browsers on one network share a limit of 60 paid readings a day. The limit trusts `x-forwarded-for`, which [Vercel overwrites](https://vercel.com/docs/headers/request-headers) so a visitor can't choose it. Check that first if anything else sits in front of the app.
- **From ticket 10.** Apply the updated schema on Neon. Set `CRON_SECRET` and verify [scheduled cleanup](../../../README.md#daily-cleanup) runs in production without a page visit. Use distinct practice wording to check hosting logs, database logs, error reporting and traces. Local checks cover the application’s output only.
- **From ticket 13.** The [local rehearsal](../../../docs/portfolio.md#judging-new-wording) used simulated OpenAI replies. Apply the [schema](../../../src/server/schema.sql) including `submissions.waiting_until` to the original Neon database without opening another ledger. Configure both [server variables](../../../README.md#live-judging) before the first visit of the Pacific day. Verify the hosted notice, pinned version, recovery on reload and ledger against the real services.
- **From ticket 14.** Apply the [schema](../../../src/server/schema.sql) again before deploying this version. A game that’s open at the time isn’t measured. Leave `AIRTIGHT_REAL_PLAYERS` unset while you check the hosted build, so those days stay [rehearsals](../../../README.md#measure-play). Set it to `1` on the day the link goes out, before anyone submits a rule. From then on anyone who plays counts as a player, including us. Don’t play from the main checkout on those days. Its `npm run dev` uses the live database without that setting, so a rule submitted there first would file the whole day as a rehearsal. After the hosted game, run `npm run measurements` from the main checkout, which reads the live database without changing it. Check that every score is timed and that the paid calls match the readings.
- **Terra follow-up.** Check for `gpt-6.1-terra-v1` on the first new live day. An open Sol day must keep its own judge, notice, prices and saved judgments until Pacific midnight.
- **Schema on Neon.** Done, so the three notes above about applying it are out of date. The original database has had [the schema](../../../src/server/schema.sql) from `868442a` since 2026-12-28. Its tables match a fresh install, and its one ledger and 120 testing calls ($0.213648) are unchanged. No game had been opened there yet. Apply it again only if the file changes before you deploy.
- **From the ticket 14 retro.** Deployed from GitHub, the site would return a 500 on its first visit. The private puzzle isn’t in Git, and the build leaves out the practice one because the server chooses its file at run time. We saw this by running only the deployed files on an empty Postgres database, not on Vercel. [The plan](../../../docs/first-build.md#architecture) keeps puzzles in Neon, so one fix is to save the reviewed puzzle there from the main checkout and open each day from it. The [production tests](../../../tests/build.test.ts) now run only the deployed files, so have one open a day without `AIRTIGHT_PUZZLE_FILE`. If the schema changes, run `npm run apply:schema` in the main checkout before deploying. Live settings are in `.env.live` there, so its `npm run dev` no longer uses the live database and ticket 14’s warning about that is out of date. Keep it that way: [`vercel env pull`](https://vercel.com/docs/cli/env) writes to `.env.local` unless you name another file.
