/** Words the explanation. Receives amounts and dates only, never a name or a ticket number, and keeps nothing. */
import { gate, withBody } from "../../../lib/app/live";
import { readExplainRequest, wordExplanation } from "../../../lib/app/explain";

export const maxDuration = 20;
const HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const refused = gate(request, "explain");
  if (refused) return refused;
  const body = await withBody(request, 16_000);
  const asked = readExplainRequest(await body?.json().catch(() => null));
  if (!asked) return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  const { sentences, source, why } = await wordExplanation(asked);
  console.info(`explain: ${asked.case} used ${source}${why ? ` (${why})` : ""}`);
  return Response.json({ sentences, source }, { headers: HEADERS });
}
