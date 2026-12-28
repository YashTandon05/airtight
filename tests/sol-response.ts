import practice from "../puzzles/practice-umbrellas.json" with { type: "json" };

/** The practice puzzle's fixed reading, or a 7/10 reading for any other rule. */
export function verdictsFor(rule: string) {
  const known = [...practice.examples, practice.winning].find((entry) => entry.rule === rule);
  return (known ?? practice.examples[1]).judgment.verdicts;
}

/** A simulated Responses API reply. By default the practice rule earns 7/10 and costs $0.0088. */
export function reading(verdicts = practice.examples[1].judgment.verdicts) {
  return Response.json({
    model: "gpt-6.2-sol", status: "completed",
    usage: { input_tokens: 900, output_tokens: 700 },
    output: [{ type: "message", role: "assistant", content: [
      { type: "output_text", text: JSON.stringify({ verdicts }) },
    ] }],
  });
}
