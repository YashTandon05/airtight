"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DemoRequest, DemoScore } from "../src/server/demo.ts";
import { Feedback } from "./feedback.tsx";

type Outcome = { status: "loading" } | { status: "failed"; error: string } | { status: "scored"; result: DemoScore };
type Props = { gameId: string; examples: { id: string; rule: string }[]; offerPerfect: boolean };

/** The folded sections below the game. On a phone they would open below the screen, as if nothing had happened. */
export function Extras({ children }: { children: ReactNode }) {
  return (
    <div className="extras" onClick={({ target }) => {
      const section = (target as Element).closest("summary")?.parentElement as HTMLDetailsElement | undefined;
      requestAnimationFrame(() => section?.open && section.scrollIntoView({ block: "nearest" }));
    }}>
      {children}
    </div>
  );
}

export function Demo({ gameId, examples, offerPerfect }: Props) {
  const [choice, setChoice] = useState<DemoRequest>();
  const [outcome, setOutcome] = useState<Outcome>();
  const latest = useRef<DemoRequest>(undefined);
  const opened = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    opened.current?.scrollIntoView({ block: "nearest" }); // The score above it just closed, which can pull it off a short screen.
  }, [choice]);

  async function choose(next: DemoRequest) {
    latest.current = next;
    setChoice(next);
    setOutcome({ status: "loading" });
    const reply = await requestScore(next);
    // A slow reply must not replace the score of a later choice.
    if (latest.current === next) setOutcome(reply);
  }

  function example(rule: string, next: DemoRequest) {
    const selected = !!choice && ("perfect" in next
      ? "perfect" in choice
      : "exampleId" in choice && choice.exampleId === next.exampleId);
    return (
      <>
        {/* Picking an open rule closes it. One that didn't load is tried again, as its message says. */}
        <button
          type="button"
          ref={selected ? opened : null}
          aria-expanded={selected}
          onClick={() => selected && outcome?.status !== "failed" ? setChoice(undefined) : choose(next)}
        >
          {rule}
          <svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="10" />
            <path d={selected ? "m7 9 4 4 4-4" : "m9 7 4 4-4 4"} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="result" aria-live="polite">
          {selected && outcome?.status === "loading" && <p>Getting the score…</p>}
          {selected && outcome?.status === "failed" && <p>{outcome.error}</p>}
          {selected && outcome?.status === "scored" && (
            <>
              <p className="score">Demo score {outcome.result.score}/10</p>
              {outcome.result.rule && <p>{outcome.result.rule}</p>}
              <Feedback {...outcome.result} />
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <section className="demo" aria-labelledby="demo">
      <details open={offerPerfect}>
        <summary><h2 id="demo">Demo</h2></summary>
        <div className="demo-body">
          <p>Pick a pre-scored rule to see how it did. You won’t use a try.</p>
          <ul className="examples">
            {examples.map(({ id, rule }) => <li key={id}>{example(rule, { gameId, exampleId: id })}</li>)}
            {offerPerfect && <li>{example("Reveal a 10/10 example", { gameId, perfect: true })}</li>}
          </ul>
        </div>
      </details>
    </section>
  );
}

async function requestScore(choice: DemoRequest): Promise<Outcome> {
  try {
    const response = await fetch("/api/demo", { method: "POST", body: JSON.stringify(choice) });
    const data = await response.json();
    if (!response.ok && typeof data.error !== "string") throw new Error("Missing error message"); // The host can send errors of its own.
    return response.ok ? { status: "scored", result: data } : { status: "failed", error: data.error };
  } catch {
    return { status: "failed", error: "That score didn’t load. Pick the rule again to retry." };
  }
}
