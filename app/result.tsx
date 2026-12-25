import type { ReactNode } from "react";
import type { Progress } from "../src/game/progress.ts";

type Props = {
  history: Progress["history"];
  finish: NonNullable<Progress["finish"]>;
  children: ReactNode;
};

export function Result({ history, finish: { bestIndex, cases }, children }: Props) {
  const best = history[bestIndex];
  return (
    <>
      <div className="row">
        <h2 id="play">Today’s result</h2>
        <strong>{`Best score ${best.score}/10`}</strong>
      </div>
      <ol className="scores" aria-label="Your tries">
        {history.map(({ rule, score }, index) => (
          <li key={index} className={score === best.score ? "best" : ""}>
            <strong className="points">{`${score}/10`}</strong>
            <strong>Try {index + 1}{score === best.score && " · Best"}</strong>
            <p>{rule}</p>
          </li>
        ))}
      </ol>
      {children}
      <h3>{`All ten cases for try ${bestIndex + 1}`}</h3>
      <ol className="cases">
        {cases.map(({ situation, target, verdict, reason }, index) => (
          <li key={index}>
            <p>{situation}</p>
            <div className="comparison">
              {target === verdict ? <strong>Match</strong> : <strong className="warning">Miss</strong>}
              <span>Goal <b>{target}</b></span>
              <span>Your rule <b>{verdict}</b></span>
            </div>
            <p className="reason">{reason}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
