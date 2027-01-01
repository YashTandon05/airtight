import type { Metadata } from "next";
import { cookies } from "next/headers";
import Image from "next/image";
import { dateline } from "../src/game/dateline.ts";
import { openGame } from "../src/server/game.ts";
import { readGuest } from "../src/server/guest.ts";
import { illustration } from "./art/illustration.ts";
import { Demo, Extras } from "./demo.tsx";
import { LoadingProblem } from "./loading-problem.tsx";
import { Masthead } from "./masthead.tsx";
import { Play } from "./play.tsx";

export const metadata: Metadata = {
  alternates: { canonical: "/" }, // The Vercel address serves the same game, and search engines should list only one.
  openGraph: { type: "website", siteName: "Airtight", url: "/" },
};

// Google reads the site's name from this. The domain is its backup, because "airtight" is a common word.
const website = JSON.stringify({
  "@context": "https://schema.org", "@type": "WebSite", name: "Airtight", alternateName: "airtight.fyi", url: "https://airtight.fyi/",
});

export default async function Page() {
  const guest = readGuest(await cookies());
  const { day, puzzleId, title, setting, goal, bannedForms, examples, gameId, resetInMs, progress, outOfBudget, live, reading } = await openGame(guest);

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: website }} />
      <Masthead />
      <LoadingProblem />
      <Play
        key={gameId}
        gameId={gameId}
        dateline={dateline(day)}
        resetInMs={resetInMs}
        bannedForms={bannedForms}
        examples={examples}
        progress={progress}
        outOfBudget={outOfBudget}
        live={live}
        reading={reading}
      >
        <p className="dateline">{dateline(day)}</p>
        <h1>{title}</h1>
        <Image className="scene" {...illustration(puzzleId)} width={390} height={164} unoptimized loading="eager" />
        <p className="setting">{setting}</p>
        <section className="goal" aria-label="Goal">
          <svg aria-hidden="true" width="34" height="24" viewBox="0 0 34 24">
            <path d="M2 23 5 3 31 23" stroke="currentColor" fill="var(--field)" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          <p>{goal}</p>
        </section>
        <section className="restrictions" aria-labelledby="banned">
          <h2 id="banned">
            <svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="var(--warning)" strokeWidth="2.4">
              <circle cx="9" cy="9" r="7.5" />
              <path d="M4 4l10 10" />
            </svg>
            Banned words
          </h2>
          <ul className="banned" translate="no">
            {bannedForms.map((form) => <li key={form}>{form}</li>)}
          </ul>
        </section>
      </Play>
      <Extras>
        <details className="setting" key={gameId}>
          <summary>Read the setting</summary>
          <p>{setting}</p>
        </details>
        <Demo key={`demo ${gameId}`} gameId={gameId} examples={examples} offerPerfect={outOfBudget} />
      </Extras>
    </main>
  );
}
