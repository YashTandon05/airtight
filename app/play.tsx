"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { bestScore, type Progress } from "../src/game/progress.ts";
import { checkRule, MAX_CHARACTERS, MAX_WORDS } from "../src/game/rule.ts";
import type { PlayRequest } from "../src/server/game.ts";
import { Feedback } from "./feedback.tsx";
import { Result } from "./result.tsx";
import { FriendResult, Share } from "./share.tsx";

type Props = {
  gameId: string;
  resetAt: number;
  bannedForms: string[];
  examples: { id: string; rule: string }[];
  progress: Progress;
  outOfBudget: boolean;
};

export function Play({ gameId, resetAt, bannedForms, examples, progress, outOfBudget }: Props) {
  const [reply, setReply] = useState(progress);
  // A refreshed page can know more than the last reply, for example if another tab scored a try.
  const { history, triesLeft, finish } = progress.triesLeft < reply.triesLeft ? progress : reply;
  const [rule, setRule] = useState("");
  const [example, setExample] = useState<string>();
  const [linksExpired, setLinksExpired] = useState(false);
  const [pending, setPending] = useState<PlayRequest>();
  const [retryId, setRetryId] = useState<string>();
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useRef<HTMLElement>(null);
  const router = useRouter();
  const { words, characters, banned, problem } = checkRule(rule, bannedForms);

  useEffect(() => {
    const timer = setTimeout(() => setLinksExpired(true), resetAt - Date.now());
    return () => clearTimeout(timer);
  }, [resetAt]);

  useEffect(() => {
    if (finish && !progress.finish) {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: "start" });
    }
  }, [finish, progress.finish]);

  function edit(text: string) {
    if (text === rule) return;
    setRule(text);
    setRetryId(undefined);
    setError("");
  }

  async function play(action: PlayRequest) {
    if (pending) return;
    setPending(action);
    setError("");
    try {
      const response = await fetch("/api/tries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      const data = await response.json();
      if (!response.ok) {
        if (typeof data.error !== "string") throw new Error("Missing error message");
        // A failed retry cannot tell us whether the original delivery scored.
        if ("rule" in action && (response.status === 408 || response.status === 429 || response.status >= 500)) {
          setRetryId(action.submissionId);
        }
        // If the budget is spent, the page has something else to offer.
        if (response.status === 503) router.refresh();
        return setError(data.error);
      }
      if ("revealExample" in action) return setExample(data.rule);
      setReply(data);
      edit("");
    } catch {
      if ("rule" in action) {
        setRetryId(action.submissionId);
        return setError("Couldn’t confirm your score. Retry this submission without using an extra try.");
      }
      setError("revealExample" in action
        ? "Couldn’t load the example. Try again."
        : "Couldn’t confirm your result. Refresh to check your tries.");
    } finally {
      setPending(undefined);
    }
  }

  const friend = linksExpired
    ? <p className="notice">Today’s links have expired. Refresh for the new puzzle.</p>
    : <FriendResult gameId={gameId} finished={!!finish} />;
  if (finish) {
    return (
      <section className="play" aria-labelledby="play" ref={result} tabIndex={-1}>
        {friend}
        <Result history={history} finish={finish}>
          {!linksExpired && <Share gameId={gameId} history={history} />}
          <div className="reveal" aria-live="polite">
            {example ? (
              <>
                <h3>Verified 10/10 rule</h3>
                <p>{example}</p>
              </>
            ) : (
              <button type="button" disabled={!!pending} onClick={() => play({ gameId, revealExample: true })}>
                {pending ? "Loading…" : "Reveal a verified 10/10 rule"}
              </button>
            )}
            {error && <p className="warning">{error}</p>}
          </div>
        </Result>
      </section>
    );
  }

  const notice = outOfBudget && (
    <p className="notice">
      Airtight has spent its budget for scoring new rules.{" "}
      {history.length > 0
        ? `Your scores and tries are safe. Give up to finish with ${bestScore(history)}/10, or explore the demo below.`
        : "You can still explore today’s puzzle in the demo."}
    </p>
  );
  if (notice && history.length === 0) return <>{friend}{notice}</>;

  return (
    <section className="play" aria-labelledby="play">
      {friend}
      {notice}
      <div className="row">
        <h2 id="play"><label htmlFor="rule">Your rule</label></h2>
        <strong aria-live="polite">{`${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left`}</strong>
      </div>
      <form method="post" onSubmit={(event) => {
        event.preventDefault();
        if (!problem) void play({ gameId, rule, submissionId: retryId ?? crypto.randomUUID() });
      }}>
        <input type="hidden" name="gameId" value={gameId} />
        <div className="editor">
          <div aria-hidden="true">{highlight(rule, banned)}{"\u200b"}</div>
          <textarea
            id="rule"
            rows={2}
            placeholder="Write a rule in 15 words or fewer"
            value={rule}
            onChange={(event) => edit(event.target.value)}
            readOnly={!!pending}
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
          <select aria-label="Load an example" value="" disabled={!!pending} onChange={(event) => edit(event.target.value)}>
            <option value="" disabled>Load an example</option>
            {examples.map((example) => <option key={example.id} value={example.rule}>{example.rule}</option>)}
          </select>
          <button type="submit" disabled={!!pending || !!problem}>
            {pending && "rule" in pending ? "Scoring…" : retryId ? "Retry submission" : "Submit rule"}
          </button>
        </div>
        <p id="problem" role="status" className="warning">{error || (rule && problem)}</p>
      </form>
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
      {history.length > 0 && (
        <>
          <button className="give-up" type="button" disabled={!!pending} onClick={() => dialog.current?.showModal()}>
            {pending && "confirmGiveUp" in pending ? "Finishing…" : "Give up"}
          </button>
          <dialog ref={dialog} aria-labelledby="confirm" aria-describedby="consequence">
            <h3 id="confirm">Finish with {bestScore(history)}/10?</h3>
            <p id="consequence">
              You’ll give up {triesLeft === 1 ? "your last try" : "both remaining tries"} and see all ten cases.
              You can’t undo this.
            </p>
            <form className="actions" method="dialog">
              <button type="submit" className="secondary">Cancel</button>
              <button type="submit" onClick={() => play({ gameId, confirmGiveUp: true })}>Finish now</button>
            </form>
          </dialog>
        </>
      )}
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
