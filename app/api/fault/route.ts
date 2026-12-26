/** Counts the steps that failed on a phone, and logs each with its trace ID. Only a number per day and code is kept. */
import { countFault, faultCounts } from "../../../lib/app/daily_cap";
import { FAULTS, STEPS, TRACE, VERSION, type Fault, type StepName } from "../../../lib/app/fault";
import { slowDown, withBody } from "../../../lib/app/live";
import { mark, withTrace } from "../../../lib/app/trace_log";

const HEADERS = { "Cache-Control": "no-store" };
const MAX_BYTES = 150;

/** Accepts only a trace ID, one of the fixed steps, one of the fixed codes and a version, exactly. */
function readFault(body: unknown): { trace: string; step: StepName; error: Fault; version: string } | null {
  if (typeof body !== "object" || body === null || Object.keys(body).length !== 4) return null;
  const { trace, step, error, version } = body as Record<string, unknown>;
  if (typeof trace !== "string" || !TRACE.test(trace) || typeof version !== "string" || !VERSION.test(version)) return null;
  const [knownStep, knownError] = [STEPS.find((s) => s === step), FAULTS.find((f) => f === error)];
  return knownStep && knownError ? { trace, step: knownStep, error: knownError, version } : null;
}

export const POST = withTrace("fault", async (request: Request): Promise<Response> => {
  const refused = slowDown(request, "fault");
  if (refused) return refused;
  const body = await withBody(request, MAX_BYTES);
  const fault = readFault(await body?.json().catch(() => null));
  if (!fault) return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  mark(fault); // this request's line becomes the phone's report
  await countFault(fault.error);
  return new Response(null, { status: 204, headers: HEADERS });
});

/** The counts for each of the last 7 days. */
export const GET = withTrace("fault_counts", async (request: Request): Promise<Response> =>
  slowDown(request, "fault_counts") ?? Response.json({ result_faults: await faultCounts() }, { headers: HEADERS }));
