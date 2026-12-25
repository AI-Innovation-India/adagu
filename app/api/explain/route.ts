/** Words the explanation. Receives amounts and dates only, never a name or a ticket number, and keeps nothing. */
import { readExplainRequest, wordExplanation } from "../../../lib/app/explain";

export const maxDuration = 20;
const HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const asked = readExplainRequest(await request.json().catch(() => null));
  if (!asked) return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  const { sentences, source, why } = await wordExplanation(asked);
  console.info(`explain: ${asked.case} used ${source}${why ? ` (${why})` : ""}`);
  return Response.json({ sentences, source }, { headers: HEADERS });
}
