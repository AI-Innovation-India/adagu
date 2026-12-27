/** Called by our Sarvam voice agent, never by a browser. The figures come from lib/rules; nothing of the request is kept or logged. */
import { createHash, timingSafeEqual } from "node:crypto";
import { slowDown, withBody } from "../../../../lib/app/live";
import { todayInIndia } from "../../../../lib/app/result";
import { withTrace } from "../../../../lib/app/trace_log";
import { agentQuote } from "../../../../lib/rules/agent_quote";

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const digest = (text: string) => createHash("sha256").update(text).digest();

/** Refuses everything when no token is set. */
function allowed(request: Request): boolean {
  const token = process.env.AGENT_TOOL_TOKEN?.trim();
  return !!token && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${token}`));
}

export const POST = withTrace("agent_quote", async (request: Request): Promise<Response> => {
  const refused = slowDown(request, "agent_quote");
  if (refused) return refused;
  if (!allowed(request)) return reply({ error: "unauthorized" }, 401);
  const body = await withBody(request, 1_000);
  // A detail that is missing or out of range is a 200 too: the agent speaks the sentence that asks for it.
  return reply({ answer: agentQuote(await body?.json().catch(() => null), todayInIndia()).answer });
});
