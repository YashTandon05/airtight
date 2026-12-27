import { useState } from "react";
import { createPortal } from "react-dom";
import type { ScoredTry } from "../src/game/progress.ts";
import { sendPlayRequest } from "./send-play-request.ts";

/** A player's own try, with what the server needs to find it. The first one is number 1. */
export type OwnTry = ScoredTry & { gameId: string; number: number };
type Props = { ownTry: OwnTry; situation: string };

/** Offers to send one verdict for review. Nothing leaves the page before "Send report". */
export function Disagree({ ownTry, situation }: Props) {
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const reported = sent || ownTry.reported?.includes(situation);
  return (
    <div className="disagree">
      {!reported && (
        <button type="button" aria-label={`I disagree: ${situation}`} onClick={() => setAsking(true)}>I disagree</button>
      )}
      <span role="status">{reported && "Reported"}</span>
      {/* A new score closes the details around this button. A form inside them would vanish and still block the page. */}
      {asking && !reported && createPortal(
        <ReportForm ownTry={ownTry} situation={situation} onClose={() => setAsking(false)} onSent={() => setSent(true)} />,
        document.body,
      )}
    </div>
  );
}

// Defined once, so React calls it when the form appears and not on every change.
const open = (dialog: HTMLDialogElement | null) => dialog?.showModal();

function ReportForm({ ownTry: { gameId, number, rule }, situation, onClose, onSent }: Props & { onClose(): void; onSent(): void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    setPending(true);
    setError("");
    try {
      const { response, data } = await sendPlayRequest({ gameId, disagree: number, situation });
      if (response.ok) onSent();
      else setError(data.error);
    } catch {
      setError("Couldn’t confirm your report. Send it again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog className="report" ref={open} aria-labelledby="misread" aria-describedby="terms" onClose={onClose}>
      <h3 id="misread">Was your rule misread?</h3>
      <blockquote>{rule}</blockquote>
      <p>{situation}</p>
      <div id="terms">
        <p>A person will check how your rule was read here. Your score stays the same, even if we got it wrong.</p>
        <p>
          We’ll keep your rule, this case and our reading to improve future games. We won’t publish your words. The
          report won’t say who sent it, so you can’t take it back.
        </p>
      </div>
      <form className="actions" method="dialog">
        {/* Once a report is on its way, closing the form can't take it back. */}
        <button type="submit" className="secondary">{pending || error ? "Close" : "Cancel"}</button>
        <button type="button" disabled={pending} onClick={send}>{pending ? "Sending…" : "Send report"}</button>
      </form>
      <p role="status" className="warning">{error}</p>
    </dialog>
  );
}
