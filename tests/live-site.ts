import { onTestFinished } from "vitest";
import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };
import { puzzleSchema } from "../src/game/puzzle.ts";
import { transaction } from "../src/server/postgres.ts";
import { savePuzzles } from "../src/server/rotation.ts";
import { startSite } from "./site.ts";

export const savePractice = () => transaction((db) => savePuzzles(db, [puzzleSchema.parse(practice)]));

/** Starts what a host would run, on a day nobody has opened yet. Only OpenAI's replies are simulated. */
export async function startLiveSite({ puzzleSaved = true } = {}) {
  await transaction(async (db) => {
    await db.query("truncate puzzles, daily_games, ledger, paid_calls, daily_calls cascade");
    await db.query("insert into ledger default values");
  });
  if (puzzleSaved) await savePractice();
  let diagnostics = "";
  const { origin, stop, control } = await startSite({ liveDatabase: process.env.DATABASE_URL, captureDiagnostics: (text) => { diagnostics += text; } });
  onTestFinished(stop);
  return { origin, control, logs: () => diagnostics, wasLogged: (text: string) => diagnostics.includes(text) };
}
