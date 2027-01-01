# Let Google list Airtight and give shared links a picture

**What to build** Open the page to search engines, show a picture with every shared link and raise the daily spending limit before the game is posted publicly.

**Blocked by** None

**Status** ready-for-agent

## Acceptance criteria

- [x] The page no longer asks search engines to leave it out. It gives `https://airtight.fyi` as its only address, because the Vercel address serves the same game.
- [x] Crawlers can read `robots.txt`, a sitemap and the site's name. “Airtight” is a common word, so the domain is its backup name.
- [x] Shared links show a 1200 × 630 picture of the public café scene, readable at 400px wide.
- [x] There's a PNG icon, because Google doesn't list SVG among the icons it reads. It's also the icon on an iPhone's home screen.
- [x] New rules for everyone together can cost $3 in a rolling 24 hours instead of $0.50, still within the $15 for play.
- [x] `www.airtight.fyi` opens the game without a certificate warning.
- [ ] Check all of it on the live site.

## Comments

- **Why `www` showed a warning.** Vercel's DNS sends every name under the domain to the site, but only `airtight.fyi` had been added to the project, so `www` was answered with a certificate for a different name. It now has its own and redirects. [The hosting steps](../../../docs/running.md#host-it-on-vercel) include it.
- **Still needs a person.** Someone with a Google account has to verify the domain in Search Console and ask for the first crawl. Google says that can take a few days to a few weeks.
