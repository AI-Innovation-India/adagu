/** The tools our Sarvam voice agent calls, never a browser. The sentences come from lib/rules; nothing of the request is kept or logged. */
import { createHash, timingSafeEqual } from "node:crypto";
import { slowDown, withBody } from "./live";
import { todayInIndia } from "./result";
import { withTrace } from "./trace_log";

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const digest = (text: string) => createHash("sha256").update(text).digest();

/** Refuses everything when no token is set. */
function allowed(request: Request): boolean {
  const token = process.env.AGENT_TOOL_TOKEN?.trim();
  return !!token && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${token}`));
}

export const agentTool = (route: "agent_quote" | "agent_readback", sentence: (body: unknown, today: string) => string) => withTrace(route, async (request: Request): Promise<Response> => {
  const refused = slowDown(request, route);
  if (refused) return refused;
  if (!allowed(request)) return reply({ error: "unauthorized" }, 401);
  const body = await withBody(request, 1_000);
  // A detail that is missing or out of range is a 200 too: the agent speaks the sentence that asks for it.
  return reply({ answer: sentence(await body?.json().catch(() => null), todayInIndia()) });
});
