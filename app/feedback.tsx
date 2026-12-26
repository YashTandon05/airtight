import type { Miss, Scored } from "../src/game/score.ts";

export function Feedback({ allowedInError, bannedInError }: Pick<Scored, "allowedInError" | "bannedInError">) {
  return (
    <>
      {allowedInError && <MissReason heading="Let through by mistake" miss={allowedInError} />}
      {bannedInError && <MissReason heading="Blocked by mistake" miss={bannedInError} />}
    </>
  );
}

function MissReason({ heading, miss }: { heading: string; miss: Miss }) {
  return (
    <article>
      <h3>{heading}</h3>
      <p>{miss.situation}</p>
      <p className="reason">{miss.reason}</p>
    </article>
  );
}
