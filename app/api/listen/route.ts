/** Turns one spoken question into Tamil text. Keeps nothing, and logs only the day's count or an error code. */
import { allowToday, capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { SarvamError } from "../../../lib/sarvam/client";
import { audioType, transcribe } from "../../../lib/sarvam/stt";

export const maxDuration = 30;
const HEADERS = { "Cache-Control": "no-store" };
/** 20 seconds from a phone is 80 KB, or about 400 KB if it ignores the bit rate it was asked for. */
const MAX_BYTES = 1_000_000;
const refuse = (error: string, status: number) => Response.json({ error }, { status, headers: HEADERS });

export async function POST(request: Request): Promise<Response> {
  const refused = gate(request, "listen");
  if (refused) return refused;
  const body = await withBody(request, MAX_BYTES);
  if (!body) return refuse("too_long", 413);
  const audio = new Uint8Array(await body.arrayBuffer());
  const type = audioType(audio);
  if (!type) return refuse("bad_request", 400);
  if (!(await allowToday("listen"))) return capReached();
  try {
    const text = await transcribe(audio, type);
    return text ? Response.json({ text }, { headers: HEADERS }) : refuse("nothing_heard", 422);
  } catch (error) {
    console.error("listen:", error instanceof SarvamError ? error.message : "unexpected error");
    return refuse("listen_failed", 502);
  }
}
