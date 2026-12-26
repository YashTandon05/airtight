import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { dirname } from "node:path";
import { text } from "node:stream/consumers";
import type { Puzzle } from "../game/puzzle.ts";
import { localPage } from "./local-page.ts";
import { decisionsSchema, readingsSchema, type Readings, type RuleSet } from "./readings.ts";

type Options = { puzzle: Puzzle; ruleSet: RuleSet; file: string; reader: string; seenBefore: string };

/** Serves the reading page on this computer and saves the reader's decisions to a private file. */
export function createReadingServer({ puzzle, ruleSet, file, reader, seenBefore }: Options): Server {
  const load = (): Readings =>
    existsSync(file)
      ? readingsSchema.parse(JSON.parse(readFileSync(file, "utf8")))
      : { puzzleId: puzzle.id, reader, stage: "development", seenBefore, verdicts: [], pairs: [] };

  // Name each field: the goal, targets, fixed judgments and `covers` must not reach the reader.
  const sheet = () => {
    const { verdicts, pairs } = load();
    return {
      setting: puzzle.setting,
      cases: puzzle.cases.map(({ id, situation }) => ({ id, situation })),
      rules: ruleSet.rules.map(({ id, rule }) => ({ id, rule })),
      pairs: ruleSet.pairs,
      decisions: { verdicts, pairs },
    };
  };

  const save = (body: string) => {
    const decisions = decisionsSchema.safeParse(parseJson(body));
    if (!decisions.success) return false;
    const record = JSON.stringify({ ...load(), ...decisions.data }, null, 2);
    mkdirSync(dirname(file), { recursive: true });
    // Replace the file in one step, so stopping mid-save can't lose earlier readings.
    writeFileSync(`${file}.tmp`, record);
    renameSync(`${file}.tmp`, file);
    return true;
  };

  return createServer(async (request, response) => {
    const route = `${request.method} ${request.url}`;
    if (route === "GET /") {
      response.setHeader("content-type", "text/html; charset=utf-8").end(localPage(new URL("sheet.html", import.meta.url)));
    } else if (route === "GET /sheet") {
      response.setHeader("content-type", "application/json").end(JSON.stringify(sheet()));
    } else if (route === "PUT /decisions") {
      response.writeHead(save(await text(request)) ? 204 : 400).end();
    } else {
      response.writeHead(404).end();
    }
  });
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}
