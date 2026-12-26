/** Answers a question from one ticket's facts and law rows. Keeps nothing, and never logs the question or a figure. */
import { capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { logStep, mark, withTrace } from "../../../lib/app/trace_log";
import { answer, readQuestion } from "../../../lib/app/question";

export const maxDuration = 20;
const HEADERS = { "Cache-Control": "no-store" };

export const POST = withTrace("ask", async (request: Request): Promise<Response> => {
  const refused = gate(request, "ask");
  if (refused) return refused;
  const body = await withBody(request, 6_000);
  const sent: unknown = await body?.json().catch(() => null);
  const startedAt = performance.now();
  const asked = readQuestion(sent); // works out the ticket's figures again
  logStep("rules", startedAt, { error: asked ? null : "bad_request" });
  if (!asked) return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  const found = await answer(asked);
  if (found.kind === "daily_cap") return capReached();
  if (found.kind === "failed") {
    mark({ cause: found.code });
    return Response.json({ error: "ask_failed" }, { status: 502, headers: HEADERS });
  }
  if (found.kind === "not_told") return Response.json({ answer: null }, { headers: HEADERS });
  mark({ fallback: found.why !== null, cause: found.why });
  return Response.json({ answer: found.reply, source: found.source }, { headers: HEADERS });
});
