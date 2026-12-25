/** Counts how often a result could not be shown. Any body is ignored, and only a number per day is kept. */
import { countFault, faultCounts } from "../../../lib/app/daily_cap";
import { slowDown } from "../../../lib/app/live";

const HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const refused = slowDown(request, "fault");
  if (refused) return refused;
  await countFault();
  return new Response(null, { status: 204, headers: HEADERS });
}

/** The count for each of the last 7 days. */
export async function GET(request: Request): Promise<Response> {
  return slowDown(request, "fault") ?? Response.json({ result_faults: await faultCounts() }, { headers: HEADERS });
}
