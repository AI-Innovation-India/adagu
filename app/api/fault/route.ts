/** Counts how often a result could not be shown. Only a number per day and kind is kept. */
import { countFault, faultCounts } from "../../../lib/app/daily_cap";
import { FAULTS, type Fault } from "../../../lib/app/fault";
import { slowDown, withBody } from "../../../lib/app/live";

const HEADERS = { "Cache-Control": "no-store" };

/** Accepts only {"event": one of the fixed names}, exactly. */
function readFault(body: unknown): Fault | null {
  if (typeof body !== "object" || body === null || Object.keys(body).length !== 1) return null;
  const { event } = body as { event?: unknown };
  return FAULTS.find((name) => name === event) ?? null;
}

export async function POST(request: Request): Promise<Response> {
  const refused = slowDown(request, "fault");
  if (refused) return refused;
  const body = await withBody(request, 100);
  const fault = readFault(await body?.json().catch(() => null));
  if (!fault) return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  await countFault(fault);
  return new Response(null, { status: 204, headers: HEADERS });
}

/** The counts for each of the last 7 days. */
export async function GET(request: Request): Promise<Response> {
  return slowDown(request, "fault_counts") ?? Response.json({ result_faults: await faultCounts() }, { headers: HEADERS });
}
