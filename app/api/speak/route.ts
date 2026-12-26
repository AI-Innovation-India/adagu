/** Reads one explanation aloud. Keeps nothing, and logs only which voice was used, the day's count or an error code. */
import { allowToday, capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { SarvamError } from "../../../lib/sarvam/client";
import { mostCalls, OTHER_VOICE, speakOther, speakTamil, type OtherLang } from "../../../lib/sarvam/tts";

export const maxDuration = 45;
const HEADERS = { "Cache-Control": "no-store" };
const MAX_LENGTH = 1800;
/** Tamil letters and simple punctuation. A digit means an amount was not put into words. */
const SPEAKABLE = /^[\p{Script=Tamil}\s.,;:!?'"“”‘’()-]+$/u;

/** A translated answer: its own letters, with amounts in digits. */
const OTHER: Record<OtherLang, RegExp> = {
  hi: /^[\p{Script=Devanagari}\u200c\u200d0-9\s.,;:!?'"“”‘’()।-]+$/u,
  te: /^[\p{Script=Telugu}\u200c\u200d0-9\s.,;:!?'"“”‘’()-]+$/u,
  kn: /^[\p{Script=Kannada}\u200c\u200d0-9\s.,;:!?'"“”‘’()-]+$/u,
  en: /^[A-Za-z0-9\s.,;:!?'"“”‘’()-]+$/u,
};
const isOther = (lang: unknown): lang is OtherLang => typeof lang === "string" && Object.hasOwn(OTHER_VOICE, lang);

export async function POST(request: Request): Promise<Response> {
  const refused = gate(request, "speak");
  if (refused) return refused;
  const sent = await withBody(request, 16_000);
  const body = (await sent?.json().catch(() => null)) as { text?: unknown; lang?: unknown } | null;
  const { text, lang = "ta" } = body ?? {};
  const readable = typeof text === "string" && (isOther(lang) ? OTHER[lang].test(text) : lang === "ta" && SPEAKABLE.test(text) && !/\p{N}/u.test(text));
  if (!readable || !text.trim() || text.length > MAX_LENGTH) {
    return Response.json({ error: "bad_request" }, { status: 400, headers: HEADERS });
  }
  if (!(await allowToday("voice", isOther(lang) ? 1 : mostCalls(text)))) return capReached();
  try {
    const { audio, path } = isOther(lang) ? { audio: await speakOther(text, lang), path: "public" } : await speakTamil(text);
    console.info(`speak: ${path}${isOther(lang) ? ` ${lang}` : ""}`);
    return new Response(audio, { headers: { ...HEADERS, "Content-Type": "audio/mpeg", "X-Voice": path } });
  } catch (error) {
    console.error("speak:", error instanceof SarvamError ? error.message : "unexpected error");
    return Response.json({ error: "speech_failed" }, { status: 502, headers: HEADERS });
  }
}
