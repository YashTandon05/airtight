import { z } from "zod";
import { replayExample } from "../../../src/server/demo.ts";

const choiceSchema = z.object({ exampleId: z.string() });

export async function POST(request: Request) {
  const choice = choiceSchema.safeParse(await request.json().catch(() => undefined));
  if (!choice.success) return Response.json({ error: "Choose one example." }, { status: 400 });

  const result = await replayExample(choice.data.exampleId);
  if (!result) return Response.json({ error: "That example isn't in this puzzle." }, { status: 404 });
  return Response.json(result);
}
