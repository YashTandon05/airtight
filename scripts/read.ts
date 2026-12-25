// Opens the reading page for one person: `npm run read -- reader-2 "What they had already seen"`.
import { existsSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { puzzleSchema } from "../src/game/puzzle.ts";
import { ruleSetSchema } from "../src/readings/readings.ts";
import { createReadingServer } from "../src/readings/server.ts";
import { PRIVATE_PUZZLE } from "../src/server/load-puzzle.ts";
import { READINGS_FOLDER, RULES_FILE } from "./readings-files.ts";

const [reader = "reader-1", seenBefore = ""] = process.argv.slice(2);
const file = `${READINGS_FOLDER}/${reader}.json`;

if (!/^reader-\d+$/.test(reader) || (!existsSync(file) && !seenBefore)) {
  console.error('Name a new reader by number and say what they had already seen:\n  npm run read -- reader-2 "Nothing"');
  process.exit(1);
}

const server = createReadingServer({
  puzzle: puzzleSchema.parse(JSON.parse(readFileSync(PRIVATE_PUZZLE, "utf8"))),
  ruleSet: ruleSetSchema.parse(JSON.parse(readFileSync(RULES_FILE, "utf8"))),
  file,
  reader,
  seenBefore,
});
server.listen(Number(process.env.PORT ?? 4400), "127.0.0.1", () => {
  console.log(`Reading page for ${reader}: http://127.0.0.1:${(server.address() as AddressInfo).port}\nPress Ctrl+C to stop. Every answer is already saved.`);
});
