import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ScoredTry } from "../src/game/progress.ts";
import { sendPlayRequest } from "./send-play-request.ts";

/** A player's own try, with what the server needs to find it. The first one is number 1. */
export type OwnTry = ScoredTry & { gameId: string; number: number };
type Props = { ownTry: OwnTry; situation: string };

const Reports = createContext<{ ask(report: Props): void; sent: Props[]; unsent?: Props } | null>(null);

/** Keep the form and its receipt when a score replaces the editor with the results. */
export function Reporting({ children }: { children: ReactNode }) {
  const [openReport, ask] = useState<Props>();
  const [sent, setSent] = useState<Props[]>([]);
  const [unsent, setUnsent] = useState<Props>();
  return (
    <Reports value={{ ask, sent, unsent }}>
      {children}
      {openReport && (
        <ReportForm {...openReport} onClose={() => ask(undefined)} onFailed={() => setUnsent(openReport)} onSent={() => {
          setSent((earlier) => [...earlier, openReport]);
          // A player can close a sending form and start a different report.
          ask((current) => current === openReport ? undefined : current);
        }} />
      )}
    </Reports>
  );
}

/** Offers to send one verdict for review. Nothing leaves the page before "Send report". */
export function Disagree({ ownTry, situation }: Props) {
  const { ask, sent, unsent } = useContext(Reports)!;
  const isThis = (report?: Props) => report?.ownTry.number === ownTry.number && report.situation === situation;
  const reported = ownTry.reported?.includes(situation) || sent.some(isThis);
  const receipt = useRef<HTMLSpanElement>(null);
  const reportedBefore = useRef(reported);
  useEffect(() => {
    // Sending removes the button and the form. Continue from here, unless the player has moved on.
    if (reported && !reportedBefore.current && document.activeElement === document.body) receipt.current?.focus();
    reportedBefore.current = reported;
  }, [reported]);
  return (
    <div className="disagree">
      {!reported && (
        <button type="button" aria-label={`I disagree: ${situation}`} onClick={() => ask({ ownTry, situation })}>I disagree</button>
      )}
      <span role="status" tabIndex={-1} ref={receipt}>{reported && "Reported"}</span>
      {/* A player can close a sending form, and then nothing else would say that the report failed. */}
      {!reported && isThis(unsent) && <p className="warning">{lostReport}</p>}
    </div>
  );
}

/**
 * Opens a question at its heading. The browser focuses the first button, which can be far below on a small screen.
 * Tapping outside doesn't close it, because in Safari and Firefox the same tap would press whatever is behind it.
 * Defined once, so React calls it when the form appears and not on every change.
 */
export const openDialog = (dialog: HTMLDialogElement | null) => {
  dialog?.showModal();
  dialog?.scrollTo(0, 0);
};

const lostReport = "Couldn’t confirm your report. Send it again.";

type FormProps = Props & { onClose(): void; onFailed(): void; onSent(): void };
function ReportForm({ ownTry: { gameId, number, rule }, situation, onClose, onFailed, onSent }: FormProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const message = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error) message.current?.scrollIntoView({ block: "nearest" }); // On a small screen it's below the buttons, out of view.
  }, [error]);

  async function send() {
    setPending(true);
    setError("");
    try {
      const { response, data } = await sendPlayRequest({ gameId, disagree: number, situation });
      if (response.ok) return onSent();
      setError(data.error);
      onFailed();
    } catch {
      setError(lostReport);
      onFailed();
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog className="report" ref={openDialog} aria-labelledby="misread" aria-describedby="terms" onClose={onClose}>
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
      <p role="status" className="warning" ref={message}>{error}</p>
    </dialog>
  );
}
