import type { Miss, ScoreFeedback } from "../src/game/score.ts";
import { Disagree, type Source } from "./disagree.tsx";

/** The demo leaves out `source`, because its scores don't come from a player's try. */
export function Feedback({ allowedInError, bannedInError, source }: ScoreFeedback & { source?: Source }) {
  return (
    <>
      {allowedInError && <MissReason heading="Let through by mistake" miss={allowedInError} source={source} />}
      {bannedInError && <MissReason heading="Blocked by mistake" miss={bannedInError} source={source} />}
    </>
  );
}

function MissReason({ heading, miss, source }: { heading: string; miss: Miss; source?: Source }) {
  return (
    <article>
      <h3>{heading}</h3>
      <p>{miss.situation}</p>
      <p className="reason">{miss.reason}</p>
      {source && <Disagree source={source} situation={miss.situation} />}
    </article>
  );
}
