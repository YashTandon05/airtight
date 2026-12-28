// Loaded only in the practice server's process, before Next wraps fetch. No external requests.
const practice = require("../puzzles/practice-umbrellas.json");
globalThis.fetch = async (url) => {
  if (String(url) !== "https://api.openai.com/v1/responses") throw new Error("Unexpected request");
  return Response.json({
    model: "gpt-6.2-sol", status: "completed", usage: { input_tokens: 900, output_tokens: 700 },
    output: [{ type: "message", role: "assistant", content: [
      { type: "output_text", text: JSON.stringify(practice.examples[1].judgment) },
    ] }],
  });
};
