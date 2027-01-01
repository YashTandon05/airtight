## Agent skills

### Where to start

Read the ticket and `GLOSSARY.md`. Before your first edit, the only other files you read whole are the ones you're about to change. Search the rest and read the lines you find. Reading everything first filled ticket 15's context in eight minutes.

### Issue tracker

Track work in local Markdown under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the labels in `docs/agents/triage-labels.md`.

### Parallel work

Build each ticket in its own Git worktree and branch. Run `git status` first. Uncommitted changes you didn't make belong to another thread. Check related worktrees at the start, before editing overlapping files and before merging. The ignored `private/` folder stays in the main checkout, and the app and scripts find it from any worktree.

The live database and the OpenAI key are in the main checkout's `.env.live`. Only `status`, `measurements`, `check:logs`, `review`, `apply:schema`, `save:puzzles`, `check:puzzles`, `check:pilot` and `compare:judges` read it. Next loads `.env.local` by itself, so keeping them there would make `npm run dev` spend real money.

Once CI passes on a merge, remove the merged worktree and its branch. Git deletes ignored files with a worktree, so first move anything in its `docs/local/` to the main checkout.

### Domain docs

Airtight has one domain with `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.

### Portfolio evidence

When completing a first-build ticket, link verified evidence in [the portfolio checklist](docs/portfolio.md) or leave the item open and record what remains. After merging, verify CI for the merged commit and link the passing run to any items it completes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
