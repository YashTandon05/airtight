"use client";

import { useRef, useState } from "react";
import type { Miss } from "../src/game/score.ts";
import type { DemoResult } from "../src/server/demo.ts";

type Outcome = { status: "loading" } | { status: "failed" } | { status: "scored"; result: DemoResult };

export function Demo({ examples }: { examples: { id: string; rule: string }[] }) {
  const [chosenId, setChosenId] = useState<string>();
  const [outcome, setOutcome] = useState<Outcome>();
  const latestId = useRef<string>(undefined);

  async function choose(exampleId: string) {
    latestId.current = exampleId;
    setChosenId(exampleId);
    setOutcome({ status: "loading" });
    const next = await requestScore(exampleId);
    // A slow reply must not replace the score of a later choice.
    if (latestId.current === exampleId) setOutcome(next);
  }

  return (
    <section className="demo" aria-labelledby="demo">
      <h2 id="demo">Demo</h2>
      <p>Pick an example rule to see how it scores. These were scored in advance, so picking one won’t use a try.</p>
      <ul className="examples">
        {examples.map(({ id, rule }) => (
          <li key={id}>
            <button type="button" aria-pressed={id === chosenId} onClick={() => choose(id)}>
              {rule}
            </button>
          </li>
        ))}
      </ul>
      <div className="result" aria-live="polite">
        {outcome?.status === "loading" && <p>Getting the score…</p>}
        {outcome?.status === "failed" && <p>That score didn’t load. Pick the rule again to retry.</p>}
        {outcome?.status === "scored" && <Result {...outcome.result} />}
      </div>
    </section>
  );
}

function Result({ score, allowedInError, bannedInError }: DemoResult) {
  return (
    <>
      <p className="score">{score}/10</p>
      {allowedInError && <MissReason heading="Let through by mistake" miss={allowedInError} />}
      {bannedInError && <MissReason heading="Blocked by mistake" miss={bannedInError} />}
    </>
  );
}

function MissReason({ heading, miss }: { heading: string; miss: Miss }) {
  return (
    <article>
      <h3>{heading}</h3>
      <p>{miss.situation}</p>
      <p className="reason">{miss.reason}</p>
    </article>
  );
}

async function requestScore(exampleId: string): Promise<Outcome> {
  try {
    const response = await fetch("/api/demo", { method: "POST", body: JSON.stringify({ exampleId }) });
    if (!response.ok) return { status: "failed" };
    return { status: "scored", result: await response.json() };
  } catch {
    return { status: "failed" };
  }
}
