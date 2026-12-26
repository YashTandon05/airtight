import { useState } from "react";
import { sendPlayRequest } from "./send-play-request.ts";

/** The player's own try that a verdict came from. */
export type Source = { gameId: string; number: number; rule: string; reported?: string[] };
type Props = { source: Source; situation: string };

/** Offers to send one verdict for review. Nothing leaves the page before "Send report". */
export function Disagree({ source, situation }: Props) {
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const reported = sent || source.reported?.includes(situation);
  return (
    <div className="disagree">
      {!reported && (
        <button type="button" aria-label={`I disagree: ${situation}`} onClick={() => setAsking(true)}>I disagree</button>
      )}
      <span role="status">{reported && "Reported"}</span>
      {asking && !reported && (
        <ReportForm source={source} situation={situation} onClose={() => setAsking(false)} onSent={() => setSent(true)} />
      )}
    </div>
  );
}

// Defined once, so React calls it when the form appears and not on every change.
const open = (dialog: HTMLDialogElement | null) => dialog?.showModal();

function ReportForm({ source: { gameId, number, rule }, situation, onClose, onSent }: Props & { onClose(): void; onSent(): void }) {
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
    <dialog ref={open} aria-labelledby="misread" aria-describedby="terms" onClose={onClose}>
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
        <button type="submit" className="secondary">Cancel</button>
        <button type="button" disabled={pending} onClick={send}>{pending ? "Sending…" : "Send report"}</button>
      </form>
      <p role="status" className="warning">{error}</p>
    </dialog>
  );
}
