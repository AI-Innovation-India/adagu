/** Answers a question from one ticket's facts and law rows. Keeps nothing, and never logs the question or a figure. */
import { capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { answer, readQuestion } from "../../../lib/app/question";

export const maxDuration = 20;
const HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const refused = gate(request, "ask");
  if (refused) return refused;
  const body = await withBody(request, 6_000);
  const asked = readQuestion(await body?.json().catch(() => null));
  if (!asked) return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  const found = await answer(asked);
  if (found.kind === "daily_cap") return capReached();
  if (found.kind === "failed") {
    console.error("ask:", found.code);
    return Response.json({ error: "ask_failed" }, { status: 502, headers: HEADERS });
  }
  if (found.kind === "not_told") {
    console.info("ask: not told");
    return Response.json({ answer: null }, { headers: HEADERS });
  }
  console.info(`ask: used ${found.source}${found.why ? ` (${found.why})` : ""}`);
  return Response.json({ answer: found.reply, source: found.source }, { headers: HEADERS });
}
