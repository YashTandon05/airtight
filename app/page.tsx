import { connection } from "next/server";
import { demoView } from "../src/server/demo.ts";
import { Demo } from "./demo.tsx";

export default async function Page() {
  await connection(); // Read the puzzle per request instead of baking it into the build.
  const { title, setting, goal, bannedForms, examples } = demoView();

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

      <Demo examples={examples} />
    </main>
  );
}
