import { cookies } from "next/headers";
import { openGame } from "../src/server/game.ts";
import { readGuest } from "../src/server/guest.ts";
import { Demo } from "./demo.tsx";
import { Play } from "./play.tsx";

export default async function Page() {
  const guest = readGuest(await cookies());
  const { title, setting, goal, bannedForms, examples, gameId, progress, outOfBudget } = await openGame(guest);

  return (
    <main>
      <p className="brand">Airtight</p>
      <h1>{title}</h1>
      <p>{setting}</p>

      <section className="goal" aria-labelledby="goal">
        <h2 id="goal">Goal</h2>
        <p>{goal}</p>
      </section>

      <section aria-labelledby="banned">
        <h2 id="banned">Banned words</h2>
        <ul className="banned">
          {bannedForms.map((form) => (
            <li key={form}>{form}</li>
          ))}
        </ul>
      </section>

      {outOfBudget && progress.history.length === 0 ? (
        <p className="notice">
          Airtight has spent its budget for scoring new rules. You can still explore today’s puzzle in the demo.
        </p>
      ) : (
        <Play
          key={gameId}
          gameId={gameId}
          bannedForms={bannedForms}
          examples={examples}
          initial={progress}
          outOfBudget={outOfBudget}
        />
      )}
      <Demo key={`demo ${gameId}`} gameId={gameId} examples={examples} offerPerfect={outOfBudget} />
    </main>
  );
}
