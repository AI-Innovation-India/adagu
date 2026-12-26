/** Reads one explanation aloud. Keeps the clip for 10 minutes so it can be sent again, and logs only timings, the day's count, error codes and whether the voice was the fallback or a repeat. */
import { allowToday, capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { mark, withTrace } from "../../../lib/app/trace_log";
import { clipKey, clipOnce } from "../../../lib/app/voice_clips";
import { causeOf } from "../../../lib/sarvam/client";
import { mostCalls, speakOther, speakTamil, type OtherLang } from "../../../lib/sarvam/tts";

export const maxDuration = 45;
const HEADERS = { "Cache-Control": "no-store" };
const MAX_LENGTH = 1800;
/** Tamil letters and simple punctuation. A digit means an amount was not put into words. */
const SPEAKABLE = /^[\p{Script=Tamil}\s.,;:!?'"“”‘’()-]+$/u;

/** A translated answer: its own letters, with amounts in digits. The text-only languages have no live voice. */
const OTHER: Partial<Record<OtherLang, RegExp>> = {
  hi: /^[\p{Script=Devanagari}\u200c\u200d0-9\s.,;:!?'"“”‘’()।-]+$/u,
  te: /^[\p{Script=Telugu}\u200c\u200d0-9\s.,;:!?'"“”‘’()-]+$/u,
  kn: /^[\p{Script=Kannada}\u200c\u200d0-9\s.,;:!?'"“”‘’()-]+$/u,
  en: /^[A-Za-z0-9\s.,;:!?'"“”‘’()-]+$/u,
};
class CapReached extends Error {}
const isOther = (lang: unknown): lang is OtherLang => typeof lang === "string" && Object.hasOwn(OTHER, lang);

export const POST = withTrace("speak", async (request: Request): Promise<Response> => {
  const refused = gate(request, "speak");
  if (refused) return refused;
  const sent = await withBody(request, 16_000);
  const body = (await sent?.json().catch(() => null)) as { text?: unknown; lang?: unknown } | null;
  const { text, lang = "ta" } = body ?? {};
  const readable = typeof text === "string" && (isOther(lang) ? OTHER[lang]!.test(text) : lang === "ta" && SPEAKABLE.test(text) && !/\p{N}/u.test(text));
  if (!readable || !text.trim() || text.length > MAX_LENGTH) {
    return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  }
  try {
    // Only a clip that has to be made is counted and paid for.
    const { clip, repeat } = await clipOnce(clipKey(text, String(lang)), async () => {
      if (!(await allowToday("voice", isOther(lang) ? 1 : mostCalls(text)))) throw new CapReached();
      return isOther(lang) ? { audio: await speakOther(text, lang), path: "public" } : speakTamil(text);
    });
    mark({ repeat });
    return new Response(clip.audio, { headers: { ...HEADERS, "Content-Type": "audio/mpeg", "X-Voice": clip.path } });
  } catch (error) {
    if (error instanceof CapReached) return capReached();
    mark({ cause: causeOf(error) });
    return Response.json({ error: "speech_failed" }, { status: 502, headers: HEADERS });
  }
});
