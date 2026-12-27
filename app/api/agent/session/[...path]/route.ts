/**
 * Stands in for Sarvam's address in the voice agent SDK, so the key stays here. The SDK puts IDs in the
 * path; they are ignored, and only our own agent can be reached. Each session counts as its longest length.
 */
import { AGENT_MINUTES } from "../../../../../lib/app/agent_limits";
import { allowToday, capReached } from "../../../../../lib/app/daily_cap";
import { gate } from "../../../../../lib/app/live";
import { mark, withTrace } from "../../../../../lib/app/trace_log";
import { agentReady, agentSession } from "../../../../../lib/sarvam/agent";
import { causeOf } from "../../../../../lib/sarvam/client";

export const maxDuration = 15;
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const GET = withTrace("agent_session", async (request: Request): Promise<Response> => {
  const refused = gate(request, "agent_session");
  if (refused) return refused;
  if (request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "bad_request" }, 403);
  if (!agentReady()) return reply({ error: "agent_failed" }, 503);
  if (!(await allowToday("agent", AGENT_MINUTES))) return capReached();
  try {
    return reply(await agentSession(10_000));
  } catch (error) {
    mark({ cause: causeOf(error) });
    return reply({ error: "agent_failed" }, 502);
  }
});
