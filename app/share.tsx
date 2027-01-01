import { useEffect, useRef, useState } from "react";
import { bestScore, type ScoredTry } from "../src/game/progress.ts";
import { shareMessage } from "../src/game/share-message.ts";
import type { ShareChoice } from "../src/game/share.ts";
import type { SharedResult } from "../src/server/game.ts";
import { linkCopied } from "./measure.ts";
import { sendPlayRequest } from "./send-play-request.ts";

export function Share({ gameId, dateline, history }: { gameId: string; dateline: string; history: ScoredTry[] }) {
  const best = bestScore(history);
  const [choice, setChoice] = useState<ShareChoice>("scores");
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSelectElement>(null);
  const message = link && shareMessage(dateline, history.map(({ score }) => score), link);

  // The Back button can restore an earlier choice without telling React. The link has to match what the menu says.
  useEffect(() => choose(menu.current!.value), []);

  useEffect(() => {
    // The button lost focus while it was disabled. It copies the message now.
    if (link && document.activeElement === document.body) button.current?.focus();
  }, [link]);

  function choose(value: string) {
    setChoice(value === "scores" ? value : Number(value));
    setLink("");
    setStatus("");
  }

  async function create() {
    setPending(true);
    setStatus("");
    try {
      const { response, data } = await sendPlayRequest({ gameId, share: choice });
      if (!response.ok) return setStatus(data.error);
      // A fragment stays out of page requests, referrers and link previews.
      setLink(`${location.origin}/#result=${data.resultId}`);
    } catch {
      setStatus("Couldn’t create a link. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      linkCopied(gameId, choice);
      setStatus("Message copied.");
    } catch {
      field.current?.select();
      setStatus("Select and copy the message below.");
    }
  }

  return (
    <section className="sharing" aria-labelledby="share">
      <h3 id="share">Compare with a friend</h3>
      <p>
        Friends see your scores right away. If you include a rule, they can read it after they finish.
        Links expire at midnight Pacific time.
      </p>
      <div className="actions">
        <select aria-label="What to share" ref={menu} value={choice} disabled={pending} onChange={(event) => choose(event.target.value)}>
          <option value="scores">Scores only</option>
          {history.map(({ score }, index) => score === best && (
            <option key={index} value={index + 1}>Include rule from try {index + 1}</option>
          ))}
        </select>
        {link ? (
          <button type="button" ref={button} onClick={copy}>Copy message</button>
        ) : (
          <button type="button" onClick={create} disabled={pending}>{pending ? "Creating…" : "Create link"}</button>
        )}
      </div>
      <p role="status" className={link ? "" : "warning"}>{status}</p>
      {message && (
        <textarea
          ref={field}
          aria-label="Message to share"
          readOnly
          rows={message.split("\n").length}
          wrap="off"
          value={message}
          onFocus={(event) => event.target.select()}
          onCopy={() => linkCopied(gameId, choice)}
        />
      )}
    </section>
  );
}

/** What the friend's link in the address shows, or why it shows nothing. */
export function useFriendResult(gameId: string, finished: boolean) {
  const [result, setResult] = useState<SharedResult | string>();

  useEffect(() => {
    let latest = 0;
    async function read(another = false) {
      const id = ++latest;
      // Apps can add a full stop to a link, or cut it short.
      const [link, viewResult] = location.hash.match(/^#result=([\da-f-]{36})?/i) ?? [];
      if (!link) return setResult(undefined);
      if (!viewResult) return setResult("This link is incomplete. Ask your friend to send it again.");
      // Finishing, or coming back to this page, checks the same link again. What it shows stays meanwhile, so the page doesn't jump.
      setResult((shown) => another || !shown ? "Opening shared result…" : shown);
      try {
        const { response, data } = await sendPlayRequest({ gameId, viewResult });
        if (id === latest) setResult(response.ok ? data : data.error);
      } catch {
        if (id === latest) setResult((shown) => typeof shown === "object" ? shown : "Couldn’t open this result. Refresh to try again.");
      }
    }
    function hashChanged() {
      void read(true);
    }
    function resume(event: PageTransitionEvent) {
      if (event.persisted) void read();
    }
    function visibilityChanged() {
      if (!document.hidden) void read();
    }
    void read();
    window.addEventListener("hashchange", hashChanged);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      latest++;
      window.removeEventListener("hashchange", hashChanged);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [gameId, finished]);

  return result;
}

export function FriendResult({ result }: { result?: SharedResult | string }) {
  if (!result) return null;
  if (typeof result === "string") return <p className="notice" role="status">{result}</p>;
  const best = Math.max(...result.scores);
  return (
    <section className="friend" aria-labelledby="friend" aria-live="polite">
      <h2 id="friend">Friend’s result</h2>
      <ol>
        {result.scores.map((score, index) => (
          <li key={index} className={score === best ? "best" : ""}>
            <span>Try {index + 1}</span>
            <strong>{score}/10</strong>
            {score === best && <b>Best</b>}
          </li>
        ))}
      </ol>
      {result.rule ? (
        <blockquote aria-label="Friend’s rule">{result.rule}</blockquote>
      ) : (
        <p>{result.includesRule
          ? "Finish today’s puzzle to see your friend’s rule."
          : "Your friend shared scores only."}</p>
      )}
    </section>
  );
}
