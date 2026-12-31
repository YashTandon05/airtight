// Checks saved logs for anything private: `npm run check:logs -- logs.jsonl traces.jsonl`. It prints labels, never the text.
// It looks for what's in the database now, so run it before the daily cleanup deletes the players' words.
import { readFileSync } from "node:fs";
import type { Puzzle } from "../src/game/puzzle.ts";
import { transaction, type Connection } from "../src/server/postgres.ts";
import { fail, finish } from "./command.ts";
import { plural } from "./format.ts";
import { findLabeled, puzzleSecrets, type LabeledText } from "./puzzle-secrets.ts";

try {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error("Name the files to check: npm run check:logs -- logs.jsonl");
  const secrets = [...await transaction(savedText), ...keys()];
  const results = files.map((file) => {
    const text = readFileSync(file, "utf8");
    const found = new Set(findLabeled(text, secrets));
    return { found, line: `${file}: ${plural(text.split("\n").length - 1, "line")}, ${found.size ? `found ${[...found].join(", ")}` : "nothing private"}` };
  });
  const answer = results.map(({ line }) => line).join("\n");
  if (results.some(({ found }) => found.size)) throw new Error(answer);
  finish(answer);
} catch (error) {
  fail(error);
}

async function savedText(db: Connection): Promise<LabeledText[]> {
  const { rows: puzzles } = await db.query<{ pack: Puzzle }>("select pack from puzzles where id in (select puzzle_id from daily_games)");
  if (!puzzles.length) throw new Error("The database has no game, so there is nothing to look for. Check logs on the day they're from.");
  const { rows: judgments } = await db.query<{ rule: string; answer: { verdicts: { reason: string }[] } }>("select rule, answer from judgments");
  const { rows: guests } = await db.query<{ id: string }>("select distinct guest_id::text as id from submissions");
  const { rows: links } = await db.query<{ id: string }>("select id::text from shared_results");
  return [
    ...puzzles.flatMap(({ pack }) => puzzleSecrets(pack)),
    ...judgments.map(({ rule }) => ({ label: "player's rule", text: rule })),
    ...judgments.flatMap(({ answer }) => answer.verdicts.map(({ reason }) => ({ label: "judge's reason", text: reason }))),
    ...guests.map(({ id }) => ({ label: "guest", text: id })),
    ...links.map(({ id }) => ({ label: "shared link", text: id })),
  ];
}

function keys(): LabeledText[] {
  const { OPENAI_API_KEY = "", DATABASE_URL = "" } = process.env;
  return [
    { label: "OpenAI key", text: OPENAI_API_KEY },
    { label: "database address", text: DATABASE_URL },
    { label: "database password", text: DATABASE_URL && decodeURIComponent(new URL(DATABASE_URL).password) },
  ].filter(({ text }) => text); // Every file contains an empty text.
}
