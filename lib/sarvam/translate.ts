import type { TranslatedLang } from "../rules/translated";
import { sarvamFetch, SarvamError } from "./client";

export const TRANSLATE_MODEL = "mayura:v1";
/** Mayura takes at most this many characters in a call. */
export const MOST_CHARACTERS = 1000;
const TIMEOUT_MS = 30_000;

type Lang = "ta" | "en" | TranslatedLang;
/** Sarvam's own code. Odia is "or" everywhere else. */
export const sarvamCode = (lang: Lang) => `${lang === "or" ? "od" : lang}-IN`;

/** One language to another, as Mayura returned it. The caller checks it: checkTranslation in lib/rules/translated.ts, or checkTerm in lib/rules/term.ts. */
export async function translate(text: string, to: "ta" | TranslatedLang, from: "ta" | "en" = "en", timeoutMs = TIMEOUT_MS): Promise<string> {
  if (text.length > MOST_CHARACTERS) throw new SarvamError("translate", null, "too_long");
  const reply = (await sarvamFetch("translate", "/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Formal: the friendlier modes leave English words in the text.
    body: JSON.stringify({ input: text, source_language_code: sarvamCode(from), target_language_code: sarvamCode(to), model: TRANSLATE_MODEL, mode: "formal", numerals_format: "international" }),
    signal: AbortSignal.timeout(timeoutMs),
  })) as { translated_text?: unknown } | null;
  if (typeof reply?.translated_text !== "string" || !reply.translated_text.trim()) throw new SarvamError("translate", 200, "no_text");
  return reply.translated_text;
}
