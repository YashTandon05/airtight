import { cookies } from "next/headers";
import { openGame } from "../src/server/game.ts";
import { readGuest } from "../src/server/guest.ts";
import { Demo } from "./demo.tsx";
import { Play } from "./play.tsx";

export default async function Page() {
  const guest = readGuest(await cookies());
  const { title, setting, goal, bannedForms, examples, gameId, resetInMs, progress, outOfBudget, live, reading } = await openGame(guest);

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

      <Play
        key={gameId}
        gameId={gameId}
        resetInMs={resetInMs}
        bannedForms={bannedForms}
        examples={examples}
        progress={progress}
        outOfBudget={outOfBudget}
        live={live}
        reading={reading}
      />
      <Demo key={`demo ${gameId}`} gameId={gameId} examples={examples} offerPerfect={outOfBudget} />
    </main>
  );
}
