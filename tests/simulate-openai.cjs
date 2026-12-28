// Loaded only in the practice server's process, before Next reads the clock or wraps fetch. No external requests.
const { setTimeout: sleep } = require("node:timers/promises");
const practice = require("../puzzles/practice-umbrellas.json");
const { reading, verdictsFor } = require("./openai-response.ts");

// A test can cut the connection to OpenAI, hold back its answers and move this server's clock.
let openAI = "answer";
let ahead = 0;
const now = Date.now;
Date.now = () => now() + ahead;
globalThis.Date = new Proxy(Date, { construct: (date, args, target) => Reflect.construct(date, args.length ? args : [date.now()], target) });
process.on("message", (change) => {
  openAI = change.openAI ?? openAI;
  if (change.now) ahead = Date.parse(change.now) - now();
  process.send("done");
});

// The 9/10 rule's first answer leaves out a case, so its player has to retry.
let interrupted = practice.examples[2].rule;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, request) => {
  if (String(url) !== "https://api.openai.com/v1/responses") throw new Error("Unexpected request");
  if (openAI === "fail") return realFetch("http://127.0.0.1:2", request); // Nothing listens there.
  const { rule } = JSON.parse(JSON.parse(request.body).input);
  do await sleep(300); // Slow enough to tell a fresh judgment from a reused one.
  while (openAI === "hold");
  const verdicts = verdictsFor(rule);
  if (rule !== interrupted) return reading(verdicts);
  interrupted = undefined;
  return reading(verdicts.slice(1));
};
