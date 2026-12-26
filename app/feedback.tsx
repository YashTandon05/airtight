import type { Miss, ScoreFeedback } from "../src/game/score.ts";
import { Disagree, type OwnTry } from "./disagree.tsx";

/** The demo leaves out `ownTry`, because it has no try to report. */
export function Feedback({ allowedInError, bannedInError, ownTry }: ScoreFeedback & { ownTry?: OwnTry }) {
  return (
    <>
      {allowedInError && <MissReason heading="Let through by mistake" miss={allowedInError} ownTry={ownTry} />}
      {bannedInError && <MissReason heading="Blocked by mistake" miss={bannedInError} ownTry={ownTry} />}
    </>
  );
}

function MissReason({ heading, miss, ownTry }: { heading: string; miss: Miss; ownTry?: OwnTry }) {
  return (
    <article>
      <h3>{heading}</h3>
      <p>{miss.situation}</p>
      <p className="reason">{miss.reason}</p>
      {ownTry && <Disagree ownTry={ownTry} situation={miss.situation} />}
    </article>
  );
}
