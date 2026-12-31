"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { bestScore, type Progress } from "../src/game/progress.ts";
import { checkRule, MAX_CHARACTERS, MAX_WORDS } from "../src/game/rule.ts";
import type { PlayRequest } from "../src/server/game.ts";
import { Reporting, type OwnTry } from "./disagree.tsx";
import { Feedback } from "./feedback.tsx";
import { startClock, stopClock, turnedAway } from "./measure.ts";
import { Result } from "./result.tsx";
import { sendPlayRequest } from "./send-play-request.ts";
import { FriendResult, Share } from "./share.tsx";

type Props = {
  gameId: string;
  resetInMs: number;
  bannedForms: string[];
  examples: { id: string; rule: string }[];
  progress: Progress;
  outOfBudget: boolean;
  live: boolean;
  reading: boolean;
};

export function Play({ children, ...props }: Props & { children: ReactNode }) {
  const [writing, setWriting] = useState(false);
  const puzzle = useRef<HTMLDivElement>(null);
  const story = !writing && !props.reading && !props.outOfBudget && props.progress.history.length === 0;

  function switchView(write: boolean) {
    setWriting(write);
    puzzle.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  return (
    <div className={story ? "story" : "game"}>
      <div className="puzzle" ref={puzzle} tabIndex={-1}>{children}</div>
      <div className="writing">
        {story && (
          <button className="begin" type="button" onClick={() => switchView(true)}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="#fffefa">
              <path d="M3 15 15.5 2.5q1.7-1.7 3.6.2l2.1 2.1q1.9 1.9.2 3.6L9 21l-7 1Z" />
              <path d="m3 15 6 6M13.4 4.6l6 6M4 20l-1 1" />
            </svg>
            Write a rule
          </button>
        )}
        <Reporting>
          <Game {...props} story={story} onBack={() => switchView(false)} />
        </Reporting>
      </div>
    </div>
  );
}

function Game({ gameId, resetInMs, bannedForms, examples, progress, outOfBudget, live, reading, story, onBack }: Props & {
  story: boolean;
  onBack(): void;
}) {
  const [reply, setReply] = useState(progress);
  // A refreshed page can know more than the last reply, for example if another tab scored a try.
  const { history, triesLeft, finish } = progress.triesLeft < reply.triesLeft ? progress : reply;
  const tries = history.map((entry, index): OwnTry => ({ ...entry, gameId, number: index + 1 }));
  const [rule, setRule] = useState("");
  const [example, setExample] = useState<string>();
  const [linksExpired, setLinksExpired] = useState(false);
  const requestStart = useRef(0);
  const resetAt = useRef(Infinity);
  const [lateScore, setLateScore] = useState<number | "dismissed">();
  const [pending, setPending] = useState<PlayRequest>();
  const [retryId, setRetryId] = useState<string>();
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useRef<HTMLElement>(null);
  const latestTry = useRef<HTMLDetailsElement>(null);
  const router = useRouter();
  const { words, characters, banned, problem } = checkRule(rule, bannedForms);

  useEffect(() => {
    // Start counting at navigation (zero on this clock) or refresh, before waiting for React.
    resetAt.current = Math.min(resetAt.current, requestStart.current + resetInMs);
    const timer = setTimeout(() => setLinksExpired(true), resetAt.current - performance.now());
    return () => clearTimeout(timer);
  }, [resetInMs]);

  useEffect(() => {
    if (!reading || finish || linksExpired) return;
    // A reload lost the original response. Check progress without making another submission.
    const timer = setTimeout(() => {
      requestStart.current = performance.now();
      router.refresh();
    }, 1500);
    return () => clearTimeout(timer);
  }, [reading, finish, linksExpired, resetInMs, router]);

  useEffect(() => {
    if (typeof lateScore !== "number") return;
    // A browser can restore this page from memory without asking the server again.
    const dismiss = () => setLateScore("dismissed");
    window.addEventListener("pagehide", dismiss);
    window.addEventListener("pageshow", dismiss);
    return () => {
      window.removeEventListener("pagehide", dismiss);
      window.removeEventListener("pageshow", dismiss);
    };
  }, [lateScore]);

  // A late score replaces the whole game, so it's always one the page didn't show before.
  const scoresShown = lateScore === undefined ? history.length : Infinity;
  useEffect(() => void stopClock(scoresShown), [scoresShown]);

  const stopped = outOfBudget && !finish;
  useEffect(() => {
    if (stopped) turnedAway(gameId);
  }, [stopped, gameId]);

  useEffect(() => {
    if (finish && !progress.finish) {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: "start" });
    }
    if (!finish && history.length > progress.history.length && !document.querySelector("dialog[open]")) {
      latestTry.current?.scrollIntoView({ block: "nearest" });
    }
  }, [finish, history.length, progress.finish, progress.history.length]);

  function edit(text: string) {
    if (text === rule) return;
    setRule(text);
    setRetryId(undefined);
    setError("");
  }

  async function play(action: PlayRequest) {
    if (pending) return;
    if ("rule" in action) startClock(action.submissionId, history.length);
    setPending(action);
    setError("");
    try {
      const { response, data, newlyScored } = await sendPlayRequest(action);
      if (!response.ok) {
        // A failed retry cannot tell us whether the original delivery scored.
        if ("rule" in action && (response.status === 408 || response.status === 429 || response.status >= 500)) {
          setRetryId(action.submissionId);
        }
        // If the budget is spent, the page has something else to offer.
        if (response.status === 503) {
          requestStart.current = performance.now();
          router.refresh();
        }
        return setError(data.error);
      }
      if ("lateScore" in data) return setLateScore(data.lateScore);
      // The server sent progress before midnight, but it crossed midnight on the way here.
      if (performance.now() >= resetAt.current) {
        if (newlyScored) setLateScore(data.history.at(-1).score);
        return;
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

  if (lateScore !== undefined) {
    return (
      <div className="notice" role="status">
        {lateScore !== "dismissed" && <p>Yesterday’s score was {lateScore}/10.</p>}
        <a href="/">Play today’s puzzle</a>
      </div>
    );
  }

  const friend = linksExpired
    ? <p className="notice">Today’s links have expired. Refresh for the new puzzle.</p>
    : <FriendResult gameId={gameId} finished={!!finish} />;
  if (finish) {
    return (
      <section className="play" aria-labelledby="play" ref={result} tabIndex={-1}>
        {friend}
        <Result tries={tries} finish={finish}>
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
    <>
      {friend}
      {notice}
      <section className="play" aria-labelledby="play" hidden={story}>
        <div className="row">
          <h2 id="play"><label htmlFor="rule">Your rule</label></h2>
          <strong className="tries" aria-live="polite">
            <span aria-hidden="true">
              {[1, 2, 3].map((number) => <i key={number} className={number <= triesLeft ? "left" : ""} />)}
            </span>
            {`${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left`}
          </strong>
        </div>
        <form method="post" onSubmit={(event) => {
          event.preventDefault();
          if (!reading && !problem) void play({ gameId, rule, submissionId: retryId ?? crypto.randomUUID() });
        }}>
          <input type="hidden" name="gameId" value={gameId} />
          <div className="rule-field">
            <div className="editor">
              <div aria-hidden="true">{highlight(rule, banned)}{"\u200b"}</div>
              <textarea
                id="rule"
                rows={2}
                placeholder="Write a rule in 15 words or fewer"
                value={rule}
                onChange={(event) => edit(event.target.value)}
                readOnly={reading || !!pending}
                aria-describedby="counts problem judge"
                aria-invalid={Boolean(rule && problem)}
              />
            </div>
            <div id="counts" className="row" aria-live="polite">
              <span className={words > MAX_WORDS ? "warning" : ""}>{words}/{MAX_WORDS} words</span>
              <span className={characters > MAX_CHARACTERS ? "warning" : ""}>{characters}/{MAX_CHARACTERS} characters</span>
            </div>
          </div>
          <p id="problem" role="status" className="warning">{error || (rule && problem)}</p>
          <details id="judge">
            {live ? (
              <>
                <summary>OpenAI reads your rule. Leave out personal details.</summary>
                <p>
                  Airtight keeps your wording for review only if you send an “I disagree” report.{" "}
                  <a href="https://developers.openai.com/api/docs/guides/your-data" target="_blank" rel="noreferrer">
                    OpenAI’s data policy
                  </a>
                </p>
              </>
            ) : (
              <>
                <summary>Local play uses fixed readings.</summary>
                <p>Only exact matches score. No AI reads your rule.</p>
              </>
            )}
          </details>
          <div className="actions">
            <button type="submit" disabled={reading || !!pending || !!problem}>
              {reading || (pending && "rule" in pending) ? "Scoring…" : retryId ? "Retry submission" : "Submit rule"}
            </button>
            <select aria-label="Load an example" value="" disabled={reading || !!pending} onChange={(event) => edit(event.target.value)}>
              <option value="" disabled>Load an example</option>
              {examples.map((example) => <option key={example.id} value={example.rule}>{example.rule}</option>)}
            </select>
          </div>
        </form>
        {!history.length && !reading && (
          <button className="back" type="button" disabled={!!pending} onClick={onBack}>Back to story</button>
        )}
        <div className="history" aria-live="polite">
          {tries.map((entry, index) => (
            <details key={index} open={index === tries.length - 1} ref={index === tries.length - 1 ? latestTry : null}>
              <summary>
                <strong>{`Try ${index + 1}`}</strong>
                <strong className="points">{`${entry.score}/10`}</strong>
                <span>{entry.rule}</span>
              </summary>
              <Feedback {...entry} ownTry={entry} />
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
    </>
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
