/** Logs how one download of a voice clip went on a phone: how long, how it ended and which try. Keeps nothing. */
import { LOADS, TRACE, VERSION } from "../../../lib/app/fault";
import { slowDown, withBody } from "../../../lib/app/live";
import { mark, withTrace } from "../../../lib/app/trace_log";

const HEADERS = { "Cache-Control": "no-store" };
const MAX_BYTES = 150;

export const POST = withTrace("voice_load", async (request: Request): Promise<Response> => {
  const refused = slowDown(request, "voice_load");
  if (refused) return refused;
  const body = (await (await withBody(request, MAX_BYTES))?.json().catch(() => null)) as Record<string, unknown> | null | undefined;
  const { trace, ms, outcome, attempt, version } = body ?? {};
  const known = LOADS.find((l) => l === outcome);
  if (!known || Object.keys(body!).length !== 5 || typeof trace !== "string" || !TRACE.test(trace) || typeof version !== "string" || !VERSION.test(version)
    || typeof ms !== "number" || !Number.isInteger(ms) || ms < 0 || ms > 120_000 || (attempt !== 1 && attempt !== 2)) {
    return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  }
  mark({ trace, version, step: "download", error: known === "loaded" ? null : known, load: { ms, outcome: known, attempt } });
  return new Response(null, { status: 204, headers: HEADERS });
});
