import { demoRequest, replayExample } from "../../../src/server/demo.ts";

export async function POST(request: Request) {
  const choice = demoRequest.safeParse(await request.json().catch(() => undefined));
  if (!choice.success) return Response.json({ error: "Choose one example." }, { status: 400 });

  const result = await replayExample(choice.data);
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result.data);
}
