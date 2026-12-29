# 15: Verify the unlisted pilot

**What to build:** Run two browsers through the fridge on Vercel and Neon before distributing a link.

**Blocked by:** 10 Cross Pacific midnight safely · 14 Measure real play without rule text

**Status:** ready-for-agent

## Acceptance criteria

- [x] Verify an unlisted deployment accepts anyone with the link, without accounts or invitation codes. Confirm the 100 human checks and the two-model comparison have evidence, with one pinned candidate.
  - Two new guests [opened the site on Vercel](../../../docs/portfolio.md#checking-the-pilot) without signing in. Both readers’ 100 decisions pass `npm run check:readings`, and the [comparison](../../../docs/model-comparison.md) chose `gpt-6.1-terra-v1`.
- [x] Play through two independent guest browsers. Exercise retries, simultaneous identical wording, a race for the last try, a tie, canceled and confirmed surrender, a friend’s gated reveal and a separate disagreement.
  - The [pilot check](../../../scripts/pilot.ts) does all of it, and passed on Vercel with the real judge.
- [x] Exercise a nearly depleted allowance, provider failure, demo fallback, midnight expiry and a late result with controlled conditions. Verify the cumulative ledger and privacy checks without draining real balances.
  - A [test](../../../tests/pilot.test.ts) replays that night with simulated replies. After the runs on Vercel, the ledger matched every reading and its [logs held nothing private](../../../docs/portfolio.md#where-players-words-could-end-up).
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
- **On hold until the cleanup runs by itself.** On 2026-12-28 the site went live from `b2f1ae4`, and the [pilot check](../../../docs/portfolio.md#checking-the-pilot) at `8e26423` passed there. Four runs cost $0.019804, and two from this computer cost $0.010883. The ledger holds 120 testing calls ($0.213648) and 18 play calls ($0.032540). The first play call ($0.001853) is from a game in the main checkout that morning, before this work. Neon has this branch’s schema and the reviewed puzzle, so the comments above about both are done. The site’s address is `PILOT_URL` in the main checkout’s `.env.live`. Keep it out of this repository.
- **Next, any time after 10:00 UTC on 2026-12-29.** Vercel starts the cleanup by itself in the hour before that, so nobody has to be there. Check before anyone opens the site that day, because a visit also cleans up the day before. If someone opens it first, check a day later instead.
  1. Look in Neon. A row for 2026-12-28 in `daily_totals` and no row for 2026-12-29 in `daily_games` prove that the cleanup ran by itself.
  2. Open the site, then look in Neon again. The new day should have the saved puzzle and `gpt-6.1-terra-v1`. The site hasn’t opened a day yet, because 2026-12-28 was opened in the main checkout.
  3. Record go or hold in the portfolio.
- **When the link goes out.** Set `AIRTIGHT_REAL_PLAYERS=1` and deploy again before anyone submits a rule that day. A running site [keeps its old settings](https://vercel.com/docs/environment-variables). That deployment may turn on Vercel’s tracing, so search the traces again.
- **How to search a run on Vercel.** Hobby deletes logs after an hour and refuses `--since 1h`, so ask for 55 minutes. Every command needs `--scope <account> --project <name>`.
  - Save `npx vercel logs runtime`, `npx vercel logs requests` and `npx vercel traces search`, each with `--environment production --since 55m --json`. Add `--limit 10000` for logs and `--limit 1000` for traces.
  - Search them for the word that `npm run check:pilot -- --paid` printed. In the main checkout, `docs/local/find-private-text.mjs` names anything else private without printing it. Delete the files afterwards.
  - `npx vercel crons run /api/cleanup` starts the cleanup early. Use PowerShell, because Git Bash turns that path into a Windows one. The request log should show a 204. A 401 means the secret is missing.

## Standards

Review of `6426545` to `f5820a5` against `b0d692c` found no broken rules and ten suggestions. All were addressed.

- The pilot check mixed up two days. If an earlier day’s game was still saved, it would have paid for three readings and then failed. It now looks only at today, and its test leaves a game from two days before.
- `save:puzzle` repeated part of a broken private file in its error. Commands that load one now share [a function](../../../src/server/load-puzzle.ts) that only names it.
- `check:private` and `save:puzzle` each had their own way to check a seal. They now share one.
- A command that couldn’t reach the database could fail without saying why. [They all](../../../scripts/command.ts) end the same way now.
- The rest covered copied test steps, names and wording.

## Spec

The review found six partial requirements, seven things that worked differently from what the ticket asked and no extra scope.

- The mix-up of two days would have failed a working site. It would also have hidden a site that trusts made-up addresses.
- The check missed a server that sends sealed cases or a friend’s rule before the page shows them. It now searches every reply. We broke the server both ways to see it fail.
- On a free account, Vercel would have refused the upload because of who wrote the commit. The wizard also blamed a broken page on a login screen. It now uploads a copy without Git’s history and looks at the status.
- This ticket called privacy verified before anyone had searched the host’s logs, and “passed” hid the check’s one complaint.
- Nothing covered Vercel’s traces, Neon’s logs, OpenAI’s logs or error reports. [The portfolio](../../../docs/portfolio.md#where-players-words-could-end-up) now says what each can keep.

The most serious finding in both was the mix-up of two days.
