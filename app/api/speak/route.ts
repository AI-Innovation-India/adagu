/** Reads one explanation aloud. Keeps nothing, and logs only which voice was used, the day's count or an error code. */
import { allowToday, capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { SarvamError } from "../../../lib/sarvam/client";
import { mostCalls, speakTamil } from "../../../lib/sarvam/tts";

export const maxDuration = 45;
const HEADERS = { "Cache-Control": "no-store" };
const MAX_LENGTH = 1800;
/** Tamil letters and simple punctuation. A digit means an amount was not put into words. */
const SPEAKABLE = /^[\p{Script=Tamil}\s.,;:!?'"“”‘’()-]+$/u;

export async function POST(request: Request): Promise<Response> {
  const refused = gate(request, "speak");
  if (refused) return refused;
  const sent = await withBody(request, 16_000);
  const body = (await sent?.json().catch(() => null)) as { text?: unknown } | null;
  const text = body?.text;
  if (typeof text !== "string" || !text.trim() || text.length > MAX_LENGTH || !SPEAKABLE.test(text) || /\p{N}/u.test(text)) {
    return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  }
  if (!(await allowToday("voice", mostCalls(text)))) return capReached();
  try {
    const { audio, path } = await speakTamil(text);
    console.info(`speak: ${path}`);
    return new Response(audio, { headers: { ...HEADERS, "Content-Type": "audio/mpeg", "X-Voice": path } });
  } catch (error) {
    console.error("speak:", error instanceof SarvamError ? error.message : "unexpected error");
    return Response.json({ error: "speech_failed" }, { status: 502, headers: HEADERS });
  }
}
