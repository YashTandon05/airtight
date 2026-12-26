import { useEffect, useRef, useState } from "react";
import { bestScore, type ScoredTry } from "../src/game/progress.ts";
import type { PlayRequest, SharedResult } from "../src/server/game.ts";

async function request(action: PlayRequest) {
  const response = await fetch("/api/tries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  const data = await response.json();
  if (!response.ok && typeof data.error !== "string") throw new Error("Missing error message");
  return data;
}

export function Share({ gameId, history }: { gameId: string; history: ScoredTry[] }) {
  const best = bestScore(history);
  const [choice, setChoice] = useState("scores");
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const field = useRef<HTMLInputElement>(null);

  async function create() {
    setPending(true);
    setMessage("");
    try {
      const data = await request({ gameId, share: choice === "scores" ? choice : Number(choice) });
      if (data.error) return setMessage(data.error);
      // A fragment stays out of page requests, referrers and link previews.
      setLink(`${location.origin}/#result=${data.resultId}`);
    } catch {
      setMessage("Couldn’t create a link. Try again.");
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Link copied.");
    } catch {
      field.current?.select();
      setMessage("Select and copy the link above.");
    }
  }

  return (
    <section className="sharing" aria-labelledby="share">
      <h3 id="share">Compare with a friend</h3>
      <p>Friends see your scores right away. If you include a rule, they can read it after they finish.
        {" "}Links expire at midnight Pacific time.</p>
      <div className="actions">
        <select aria-label="What to share" value={choice} disabled={pending} onChange={(event) => {
          setChoice(event.target.value);
          setLink("");
          setMessage("");
        }}>
          <option value="scores">Scores only</option>
          {history.map(({ score }, index) => score === best && (
            <option key={index} value={index + 1}>Include rule from try {index + 1}</option>
          ))}
        </select>
        {link ? (
          <button type="button" onClick={copy}>Copy link</button>
        ) : (
          <button type="button" onClick={create} disabled={pending}>{pending ? "Creating…" : "Create link"}</button>
        )}
      </div>
      {link && (
        <input ref={field} aria-label="Result link" readOnly value={link} onFocus={(event) => event.target.select()} />
      )}
      <p role="status">{message}</p>
    </section>
  );
}

export function FriendResult({ gameId, finished }: { gameId: string; finished: boolean }) {
  const [result, setResult] = useState<SharedResult | string>();

  useEffect(() => {
    let latest = 0;
    async function read() {
      const id = ++latest;
      const viewResult = new URLSearchParams(location.hash.slice(1)).get("result");
      if (!viewResult) return setResult(undefined);
      setResult("Opening shared result…");
      try {
        const data = await request({ gameId, viewResult });
        if (id === latest) setResult(data.error ?? data);
      } catch {
        if (id === latest) setResult("Couldn’t open this result. Refresh to try again.");
      }
    }
    function resume(event: PageTransitionEvent) {
      if (event.persisted) void read();
    }
    function visibilityChanged() {
      if (!document.hidden) void read();
    }
    void read();
    window.addEventListener("hashchange", read);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      latest++;
      window.removeEventListener("hashchange", read);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [gameId, finished]);

  if (!result) return null;
  if (typeof result === "string") return <p className="notice" role="status">{result}</p>;
  const best = Math.max(...result.scores);
  return (
    <section className="friend" aria-labelledby="friend">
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
      <p aria-live="polite">{result.rule ?? (result.includesRule
        ? "Finish today’s puzzle to see your friend’s rule."
        : "Your friend shared scores only.")}</p>
    </section>
  );
}
