// Loaded only in the practice server's process, before Next wraps fetch. No external requests.
const { reading } = require("./openai-response.ts");
globalThis.fetch = async (url) => {
  if (String(url) !== "https://api.openai.com/v1/responses") throw new Error("Unexpected request");
  return reading();
};
