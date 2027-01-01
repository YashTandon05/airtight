"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { bestScore, type Progress } from "../src/game/progress.ts";
import { checkSubmissionRule, dropInvisible, MAX_CHARACTERS, MAX_WORDS } from "../src/game/rule.ts";
import type { PlayRequest } from "../src/server/game.ts";
import { openDialog, Reporting, type OwnTry } from "./disagree.tsx";
import { Feedback } from "./feedback.tsx";
import { startClock, stopClock, turnedAway } from "./measure.ts";
import { Result } from "./result.tsx";
import { sendPlayRequest } from "./send-play-request.ts";
import { FriendResult, Share, useFriendResult } from "./share.tsx";

type Props = {
  gameId: string;
  dateline: string;
  resetInMs: number;
  bannedForms: string[];
  examples: { id: string; rule: string }[];
  progress: Progress;
  outOfBudget: boolean;
  live: boolean;
  reading: boolean;
};
/** What went wrong with one wording. It has an ID if the server may have scored it without the page hearing of it. */
type Failure = { rule: string; error: string; submissionId?: string };

const openedAt = Date.now() - performance.now();
/** Milliseconds since navigation, like performance.now(), but including any time a phone was asleep. */
const elapsed = () => Math.max(performance.now(), Date.now() - openedAt);

export function Play({ children, ...props }: Props & { children: ReactNode }) {
  const [writing, setWriting] = useState(props.reading);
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
          <Game {...props} story={story} onBack={() => switchView(false)} onDraft={() => setWriting(true)} />
        </Reporting>
      </div>
    </div>
  );
}

function Game({ gameId, dateline, resetInMs, bannedForms, examples, progress, outOfBudget, live, reading, story, onBack, onDraft }: Props & {
  story: boolean;
  onBack(): void;
  onDraft(): void;
}) {
  const [reply, setReply] = useState(progress);
  // A refreshed page can know more than the last reply, for example if another tab scored a try.
  const { history, triesLeft, finish } = progress.triesLeft < reply.triesLeft ? progress : reply;
  const tries = history.map((entry, index): OwnTry => ({ ...entry, gameId, number: index + 1 }));
  // What the player has written since their last score. Without it, the box keeps the rule that scored. It starts out
  // empty, because React overwrites what a player writes in a filled box before this code arrives.
  const [draft, setDraft] = useState<string | undefined>("");
  const rule = draft ?? history.at(-1)?.rule ?? "";
  const [replaced, setReplaced] = useState("");
  const [example, setExample] = useState<string>();
  const [linksExpired, setLinksExpired] = useState(false);
  const requestStart = useRef(0);
  const resetAt = useRef(Infinity);
  const [lateScore, setLateScore] = useState<number | "dismissed">();
  const [pending, setPending] = useState<PlayRequest>();
  const [failure, setFailure] = useState<Failure>();
  // Changing the words and back again doesn't make it another submission.
  const failed = failure?.rule === rule.trim() ? failure : undefined;
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useRef<HTMLElement>(null);
  const latestTry = useRef<HTMLDetailsElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const shown = useRef({ finish, scores: history.length, reading });
  const router = useRouter();
  const { words, characters, banned, problem } = checkSubmissionRule(rule, bannedForms);
  const scored = (text: string) => !!finish || history.at(-1)?.rule === text.trim();
  // The same words would get the same score. Without this, the second tap of a double tap could use another try.
  const ready = !reading && !problem && !scored(rule);
  const complaint = failed?.error || (rule && problem);
  const friendResult = useFriendResult(gameId, !!finish);

  useEffect(() => {
    // The Back button can restore a rule, and a player can write or pick one before this code arrives. React isn't told.
    const fields = [...form.current?.querySelectorAll<HTMLTextAreaElement | HTMLSelectElement>("textarea, select") ?? []];
    const written = fields.findLast(({ value }) => value)?.value ?? savedDraft(gameId);
    if (!written || scored(written)) {
      for (const field of fields) field.value = ""; // React thinks they already are.
      setDraft(undefined);
      return saveDraft(gameId, ""); // This also forgets yesterday's rule.
    }
    setDraft(dropInvisible(written));
    onDraft();
  }, []);

  useEffect(() => {
    // Start counting at navigation (zero on this clock) or refresh, before waiting for React.
    resetAt.current = Math.min(resetAt.current, requestStart.current + resetInMs);
    let timer: ReturnType<typeof setTimeout>;
    function checkClock() {
      clearTimeout(timer);
      const left = resetAt.current - elapsed();
      if (left > 0) timer = setTimeout(checkClock, left);
      else setLinksExpired(true);
    }
    checkClock();
    document.addEventListener("visibilitychange", checkClock); // A timer stops while a phone sleeps.
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkClock);
    };
  }, [resetInMs]);

  useEffect(() => {
    if (!reading || finish || linksExpired) return;
    // A reload lost the original response. Check progress without making another submission.
    const soon = setTimeout(refresh, 1500);
    const again = setInterval(refresh, 10_000); // In case an answer never comes.
    return () => {
      clearTimeout(soon);
      clearInterval(again);
    };
  }, [reading, finish, linksExpired, resetInMs]);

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
    // Whatever the page opened with isn't news. A reply or a refresh can bring the rest.
    const before = shown.current;
    shown.current = { finish, scores: history.length, reading };
    if (finish && !before.finish) {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: "start" });
    }
    if (!finish && history.length > before.scores && !document.querySelector("dialog[open]")) {
      latestTry.current?.scrollIntoView({ block: "nearest" });
    }
    if (draft !== undefined && scored(draft)) {
      setDraft(undefined);
      setFailure(undefined);
      saveDraft(gameId, "");
    } else if (draft && before.reading && !reading && history.length === before.scores) {
      setFailure({ rule: draft.trim(), error: "This rule couldn’t be scored. No try used." });
    }
  }, [finish, history.length, reading]);

  useEffect(() => {
    if (failure) message.current?.scrollIntoView({ block: "nearest" }); // "Finish now" is far below it.
  }, [failure]);

  function edit(edited: string) {
    const text = dropInvisible(edited);
    if (text === rule) return;
    setDraft(text);
    saveDraft(gameId, text);
  }

  function refresh() {
    requestStart.current = elapsed();
    router.refresh();
  }

  async function play(action: PlayRequest) {
    if (pending) return;
    if ("rule" in action) startClock(action.submissionId, history.length);
    setPending(action);
    setFailure(undefined);
    const fail = (error: string, submissionId = failed?.submissionId) => setFailure({ rule: rule.trim(), error, submissionId });
    try {
      const { response, data, newlyScored } = await sendPlayRequest(action);
      if (!response.ok) {
        const { status } = response;
        // If the budget is spent or another tab finished the game, the page has something else to offer.
        if (status === 503 || (status === 409 && elapsed() < resetAt.current)) refresh();
        // A failed retry cannot tell us whether the original delivery scored.
        const unconfirmed = "rule" in action && (status === 408 || status === 429 || status >= 500);
        return fail(data.error, unconfirmed ? action.submissionId : undefined);
      }
      if ("lateScore" in data) return setLateScore(data.lateScore);
      // The server sent progress before midnight, but it crossed midnight on the way here.
      if (elapsed() >= resetAt.current) {
        if (newlyScored) setLateScore(data.history.at(-1).score);
        return;
      }
      if ("revealExample" in action) return setExample(data.rule);
      setReply(data);
    } catch {
      if ("rule" in action) {
        return fail("Couldn’t confirm your score. Retry this submission without using an extra try.", action.submissionId);
      }
      fail("revealExample" in action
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
    ? <p className="notice">Today’s links have expired. Refresh for the new game.</p>
    : <FriendResult result={friendResult} />;
  if (finish) {
    return (
      <section className="play" aria-labelledby="play" ref={result} tabIndex={-1}>
        {friend}
        <Result tries={tries} finish={finish}>
          {!linksExpired && <Share gameId={gameId} dateline={dateline} history={history} />}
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
            {failed && <p className="warning">{failed.error}</p>}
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
            <span>{`${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left`}</span>
          </strong>
        </div>
        <form method="post" ref={form} onSubmit={(event) => {
          event.preventDefault();
          if (ready) void play({ gameId, rule, submissionId: failed?.submissionId ?? crypto.randomUUID() });
        }}>
          <input type="hidden" name="gameId" value={gameId} />
          <div className="rule-field">
            <div className="editor">
              {/* A translated copy would no longer match the textarea, and React would lose track of it and crash. */}
              <div aria-hidden="true" translate="no">{highlight(rule, banned)}{"\u200b"}</div>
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
            <div id="counts" className="row">
              <span className={words > MAX_WORDS ? "warning" : ""}>{`${words}/${MAX_WORDS} words`}</span>
              <span className={characters > MAX_CHARACTERS ? "warning" : ""}>{`${characters}/${MAX_CHARACTERS} characters`}</span>
            </div>
          </div>
          <p id="problem" role="status" className={complaint ? "warning" : ""} ref={message}>
            {complaint || (scored(rule) && !reading && !outOfBudget && "Change your rule to try again.")}
          </p>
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
            <button type="submit" disabled={!ready || !!pending}>
              {reading || (pending && "rule" in pending) ? "Scoring…" : failed?.submissionId ? "Retry submission" : "Submit rule"}
            </button>
            <select
              aria-label="Load an example"
              value=""
              disabled={reading || !!pending}
              onChange={(event) => {
                if (rule && !examples.some((example) => example.rule === rule)) setReplaced(rule);
                edit(event.target.value);
              }}
              onKeyDown={(event) => {
                // On Windows, an arrow or letter would replace the player's rule without showing the examples first.
                if (!event.currentTarget.showPicker || event.ctrlKey || event.metaKey || !/^(Arrow|Home|End|Page|.$)/.test(event.key)) return;
                event.preventDefault();
                event.currentTarget.showPicker();
              }}
            >
              <option value="" disabled>Load an example</option>
              {replaced && replaced !== rule && <option value={replaced}>{`Your rule: ${replaced}`}</option>}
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
            <button className="give-up" type="button" disabled={!!pending} onClick={() => openDialog(dialog.current)}>
              {pending && "confirmGiveUp" in pending ? "Finishing…" : "Give up"}
            </button>
            <dialog ref={dialog} aria-labelledby="confirm" aria-describedby="consequence">
              <h3 id="confirm">{`Finish with ${bestScore(history)}/10?`}</h3>
              <p id="consequence">
                {`You’ll give up ${triesLeft === 1 ? "your last try" : "both remaining tries"} and see all ten cases. You can’t undo this.`}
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

// This tab's storage keeps an unscored rule through a reload. The server remembers the ones that scored.
const draftKey = "airtight-draft";
function savedDraft(gameId: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "{}");
    return saved.gameId === gameId ? saved.rule : "";
  } catch {
    return "";
  }
}
function saveDraft(gameId: string, rule: string) {
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({ gameId, rule }));
  } catch {}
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
