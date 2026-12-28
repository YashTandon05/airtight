# 15: Verify the unlisted pilot

**What to build:** Run two browsers through the fridge on Vercel and Neon before distributing a link.

**Blocked by:** 10 Cross Pacific midnight safely · 14 Measure real play without rule text

**Status:** ready-for-human

## Acceptance criteria

- [ ] Verify an unlisted deployment accepts anyone with the link, without accounts or invitation codes. Confirm the 100 human checks and the two-model comparison have evidence, with one pinned candidate.
- [ ] Play through two independent guest browsers. Exercise retries, simultaneous identical wording, a race for the last try, a tie, canceled and confirmed surrender, a friend’s gated reveal and a separate disagreement.
- [ ] Exercise a nearly depleted allowance, provider failure, demo fallback, midnight expiry and a late result with controlled conditions. Verify the cumulative ledger and privacy checks without draining real balances.
  - Only Vercel’s logs and traces are left. [Two rehearsals on 2026-12-28](../../../docs/portfolio.md#checking-the-pilot) cover the rest, and [tests](../../../tests/pilot.test.ts) replay them.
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
- **On hold until the site is on Vercel.** On 2026-12-28 every step of the [pilot check](../../../docs/portfolio.md#checking-the-pilot) passed from this computer, with the real judge and our Neon database. The command still ended with one complaint. A server here trusts an address that a visitor makes up, and Vercel replaces it. Two runs cost $0.010883. Neon has this branch’s schema and the reviewed puzzle, so the comments above about both are done. Its ledger holds 120 testing calls ($0.213648) and 7 play calls ($0.012736). The first play call ($0.001853) is from a game in the main checkout that morning, before this work. Neon logs no statements, and it logs errors without their values. Both readers’ 100 decisions pass `npm run check:readings`, and the [comparison](../../../docs/model-comparison.md) chose `gpt-6.1-terra-v1`.
- **Next, for a person.** Open Git Bash in the main checkout and run `bash docs/local/setup-vercel.sh`. It signs in to Vercel, creates the project, sends its three settings, uploads this branch’s last commit and checks that anyone can open the page. It saves the address as `PILOT_URL` in `.env.live`. Keep the address out of this repository.
- **Then, for an agent.** Only the main checkout has `.env.live`. Until this branch is merged, run step 1 from its worktree with `node --env-file=<main checkout>/.env.live scripts/check-pilot.ts --paid`.
  1. Run `npm run check:pilot -- --paid`. On Vercel it should end with “Everything worked.” This checks the address header from ticket 09 too.
  2. Within an hour, save the host’s logs with `npx vercel logs runtime --project <name> --environment production --since 1h --limit 10000 --json`, then `logs requests` with the same options. Hobby deletes them after an hour. Save the traces with `npx vercel traces search --project <name> --environment production --since 1h --limit 1000 --json`. Search all three for the word that step 1 printed. In the main checkout, `docs/local/find-private-text.mjs` names anything else private in a file without printing it. Delete the files afterwards.
  3. Leave the site alone for six minutes so Neon goes to sleep. Then open it again and look for errors in the runtime logs. Also start the cleanup once with `npx vercel crons run /api/cleanup --project <name>`. The request log should show a 204. A 401 means the secret is missing.
  4. Run `npm run measurements`. A new rule took 14 to 19 seconds from here because the database is far away. Record what it takes on Vercel. The numbers for 2026-12-28 include the runs from this computer.
  5. The next day, after 10:00 UTC and before anyone visits, look in Neon for the day before in `daily_totals` and no new row in `daily_games`. That proves the cleanup ran by itself. The first visit then has to open the day with the saved puzzle.
  6. Record go or hold in the portfolio.
- **When the link goes out.** Set `AIRTIGHT_REAL_PLAYERS=1` and deploy again before anyone submits a rule that day. A running site [keeps its old settings](https://vercel.com/docs/environment-variables).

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
