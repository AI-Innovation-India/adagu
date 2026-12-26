import type { TranslatedLang } from "../rules/translated";
import { sarvamFetch, SarvamError } from "./client";

export const TRANSLATE_MODEL = "mayura:v1";
/** Mayura takes at most this many characters in a call. */
export const MOST_CHARACTERS = 1000;
const TIMEOUT_MS = 30_000;

/** English to one language, as Mayura returned it. The caller checks it: see checkTranslation in lib/rules/translated.ts. */
export async function translate(text: string, to: TranslatedLang): Promise<string> {
  if (text.length > MOST_CHARACTERS) throw new SarvamError("translate", null, "too_long");
  const reply = (await sarvamFetch("translate", "/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Formal: the friendlier modes leave English words in the text.
    body: JSON.stringify({ input: text, source_language_code: "en-IN", target_language_code: `${to}-IN`, model: TRANSLATE_MODEL, mode: "formal", numerals_format: "international" }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })) as { translated_text?: unknown } | null;
  if (typeof reply?.translated_text !== "string" || !reply.translated_text.trim()) throw new SarvamError("translate", 200, "no_text");
  return reply.translated_text;
}
