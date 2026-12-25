"use client";

import { useRef, useState } from "react";
import type { DemoRequest, DemoScore } from "../src/server/demo.ts";
import { Feedback } from "./feedback.tsx";

type Outcome = { status: "loading" } | { status: "failed"; error: string } | { status: "scored"; result: DemoScore };
type Props = { gameId: string; examples: { id: string; rule: string }[]; offerPerfect: boolean };

export function Demo({ gameId, examples, offerPerfect }: Props) {
  const [choice, setChoice] = useState<DemoRequest>();
  const [outcome, setOutcome] = useState<Outcome>();
  const latest = useRef<DemoRequest>(undefined);

  async function choose(next: DemoRequest) {
    latest.current = next;
    setChoice(next);
    setOutcome({ status: "loading" });
    const reply = await requestScore(next);
    // A slow reply must not replace the score of a later choice.
    if (latest.current === next) setOutcome(reply);
  }

  return (
    <section className="demo" aria-labelledby="demo">
      <h2 id="demo">Demo</h2>
      <p>Pick an example rule to see how it scores. These were scored in advance, so picking one won’t use a try.</p>
      <ul className="examples">
        {examples.map(({ id, rule }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={!!choice && "exampleId" in choice && choice.exampleId === id}
              onClick={() => choose({ gameId, exampleId: id })}
            >
              {rule}
            </button>
          </li>
        ))}
        {offerPerfect && (
          <li>
            <button
              type="button"
              aria-pressed={!!choice && "perfect" in choice}
              onClick={() => choose({ gameId, perfect: true })}
            >
              Reveal a 10/10 example
            </button>
          </li>
        )}
      </ul>
      <div className="result" aria-live="polite">
        {outcome?.status === "loading" && <p>Getting the score…</p>}
        {outcome?.status === "failed" && <p>{outcome.error}</p>}
        {outcome?.status === "scored" && (
          <>
            <p className="score">{outcome.result.score}/10</p>
            {outcome.result.rule && <p>{outcome.result.rule}</p>}
            <Feedback {...outcome.result} />
          </>
        )}
      </div>
    </section>
  );
}

async function requestScore(choice: DemoRequest): Promise<Outcome> {
  try {
    const response = await fetch("/api/demo", { method: "POST", body: JSON.stringify(choice) });
    const data = await response.json();
    return response.ok ? { status: "scored", result: data } : { status: "failed", error: data.error };
  } catch {
    return { status: "failed", error: "That score didn’t load. Pick the rule again to retry." };
  }
}
