"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { checkRule, MAX_CHARACTERS, MAX_WORDS } from "../src/game/rule.ts";
import type { Progress } from "../src/server/game.ts";
import { Feedback } from "./feedback.tsx";

type Props = {
  gameId: string;
  bannedForms: string[];
  examples: { id: string; rule: string }[];
  initial: Progress;
};

export function Play({ gameId, bannedForms, examples, initial }: Props) {
  const [{ history, triesLeft }, setProgress] = useState(initial);
  const [rule, setRule] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { words, characters, banned, problem } = checkRule(rule, bannedForms);

  function edit(text: string) {
    setRule(text);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (problem || pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/tries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId, rule }),
      });
      const data = await response.json();
      if (!response.ok) return setError(data.error);
      setProgress(data);
      edit("");
    } catch {
      setError("Couldn’t confirm your score. Refresh to check your tries.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="play" aria-labelledby="play">
      <div className="row">
        <h2 id="play">{triesLeft ? <label htmlFor="rule">Your rule</label> : "Today’s result"}</h2>
        <strong aria-live="polite">
          {triesLeft ? `${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left` : "Finished"}
        </strong>
      </div>
      {triesLeft > 0 && (
        <form onSubmit={submit} method="post">
          <input type="hidden" name="gameId" value={gameId} />
          <div className="editor">
            <div aria-hidden="true">{highlight(rule, banned)}{"\u200b"}</div>
            <textarea
              id="rule"
              rows={2}
              placeholder="Write a rule in 15 words or fewer"
              value={rule}
              onChange={(event) => edit(event.target.value)}
              readOnly={pending}
              aria-describedby="counts problem local"
              aria-invalid={Boolean(rule && problem)}
            />
          </div>
          <div id="counts" className="row" aria-live="polite">
            <span className={words > MAX_WORDS ? "warning" : ""}>{words}/{MAX_WORDS} words</span>
            <span className={characters > MAX_CHARACTERS ? "warning" : ""}>{characters}/{MAX_CHARACTERS} characters</span>
          </div>
          <p id="local">Local play uses fixed readings. Only exact matches score. No AI reads your rule.</p>
          <div className="actions">
            <select aria-label="Load an example" value="" disabled={pending} onChange={(event) => edit(event.target.value)}>
              <option value="" disabled>Load an example</option>
              {examples.map((example) => <option key={example.id} value={example.rule}>{example.rule}</option>)}
            </select>
            <button type="submit" disabled={pending || !!problem}>{pending ? "Scoring…" : "Submit rule"}</button>
          </div>
          <p id="problem" role="status" className="warning">{error || (rule && problem)}</p>
        </form>
      )}
      <div className="history" aria-live="polite">
        {history.map((entry, index) => (
          <details key={index} open={index === history.length - 1}>
            <summary>
              <strong>{`Try ${index + 1}`}</strong>
              <strong className="points">{`${entry.score}/10`}</strong>
              <span>{entry.rule}</span>
            </summary>
            <Feedback {...entry} />
          </details>
        ))}
      </div>
    </section>
  );
}

// The text behind the textarea wraps with the input. Only its marks are visible.
function highlight(rule: string, banned: { start: number; end: number }[]) {
  const parts: ReactNode[] = [];
  let next = 0;
  for (const { start, end } of banned) {
    parts.push(rule.slice(next, start), <mark key={start}>{rule.slice(start, end)}</mark>);
    next = end;
  }
  return [...parts, rule.slice(next)];
}
