// Loaded only in the practice server's process, before Next wraps fetch. No external requests.
const { setTimeout: sleep } = require("node:timers/promises");
const practice = require("../puzzles/practice-umbrellas.json");
const { reading, verdictsFor } = require("./openai-response.ts");

// The 9/10 rule's first answer leaves out a case, so its player has to retry.
let interrupted = practice.examples[2].rule;
globalThis.fetch = async (url, { body }) => {
  if (String(url) !== "https://api.openai.com/v1/responses") throw new Error("Unexpected request");
  const { rule } = JSON.parse(JSON.parse(body).input);
  await sleep(300); // Slow enough to tell a fresh judgment from a reused one.
  const verdicts = verdictsFor(rule);
  if (rule !== interrupted) return reading(verdicts);
  interrupted = undefined;
  return reading(verdicts.slice(1));
};
