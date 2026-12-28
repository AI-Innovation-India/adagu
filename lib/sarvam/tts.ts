import type { AnswerText } from "../rules/translated";
import { mark } from "../app/trace_log";
import { SarvamError, sarvamFetch } from "./client";
import { sarvamCode } from "./translate";

export const TTS_MODEL = "bulbul:v4-flash";
export type VoicePath = "preview" | "public";

/** The public Tamil voice. The preview one comes from SARVAM_TTS_VOICE: the two models do not accept the same voices. */
export const VOICE = "thenmozhi_ta_customer";
/** Only the public voice is slowed a little, for an elderly listener. */
export const PACE: Record<VoicePath, number> = { preview: 1, public: 0.9 };
/** The preview model and its voice, both only from the environment. Null unless both are set. */
function previewSettings(): { model: string; voice: string } | null {
  const [model, voice] = [process.env.SARVAM_TTS_MODEL?.trim(), process.env.SARVAM_TTS_VOICE?.trim()];
  return model && voice ? { model, voice } : null;
}
/** The public voices for translated answers, and for English when a translation cannot be used. */
export type OtherLang = AnswerText["lang"];
export const OTHER_VOICE: Record<OtherLang, string> = { hi: "ritu_hi_customer", te: "bindu_te_customer", kn: "spoorthi_kn_customer", en: "ishita_en_customer",
  // Only for saved samples: see TEXT_ONLY in lib/rules/translated.ts.
  ml: "sreejith_ml_customer", bn: "roopa_bn_conversational", mr: "ishita_mr_conversational", gu: "pooja_gu_customer", or: "snigdha_or_customer", pa: "anand_pa_customer",
};
const PREVIEW_TIMEOUT_MS = 10_000;
const PUBLIC_TIMEOUT_MS = 30_000;
const PREVIEW_MAX_LENGTH = 500;

type Bytes = Uint8Array<ArrayBuffer>;
type Codec = "mp3" | "opus";

async function request(path: VoicePath, model: string, speaker: string, text: string, codec: Codec, signal: AbortSignal, lang: OtherLang | "ta" = "ta"): Promise<Bytes> {
  // temperature and preprocessing belong to the public model. Tamil amounts are already in words;
  // in the other languages the model reads out the digits.
  const settings = path === "public" ? { temperature: 0.3, enable_preprocessing: lang !== "ta" } : {};
  const reply = (await sarvamFetch("speech", "/text-to-speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text, language_code: sarvamCode(lang), model, speaker, pace: PACE[path], ...settings,
      speech_sample_rate: 24000, output_audio_codec: codec,
    }),
    signal,
  })) as { audios?: unknown };
  const audio = Array.isArray(reply.audios) ? reply.audios[0] : null;
  if (typeof audio !== "string" || audio === "") throw new SarvamError("speech", 200, "no_audio");
  return new Uint8Array(Buffer.from(audio, "base64"));
}

/** Whole sentences, joined up to the limit. */
export function splitText(text: string, limit = PREVIEW_MAX_LENGTH): string[] {
  const parts: string[] = [];
  for (const sentence of text.split(/(?<=[.!?]) /)) {
    const last = parts.at(-1);
    if (last !== undefined && last.length + 1 + sentence.length <= limit) parts[parts.length - 1] = `${last} ${sentence}`;
    else parts.push(sentence);
  }
  return parts;
}

/** Null when no preview model and voice are set. All parts share one 10 second limit. */
export async function speakPreview(text: string, codec: Codec = "mp3"): Promise<Bytes | null> {
  const set = previewSettings();
  if (!set) return null;
  const signal = AbortSignal.timeout(PREVIEW_TIMEOUT_MS);
  const clips = await Promise.all(splitText(text).map((part) => request("preview", set.model, set.voice, part, codec, signal)));
  return new Uint8Array(Buffer.concat(clips)); // MP3 and Ogg clips can be joined end to end
}

export const speakPublic = (text: string, codec: Codec = "mp3") =>
  request("public", TTS_MODEL, VOICE, text, codec, AbortSignal.timeout(PUBLIC_TIMEOUT_MS));

/** A translated answer. Always the public voice. */
export const speakOther = (text: string, lang: OtherLang, codec: Codec = "mp3") =>
  request("public", TTS_MODEL, OTHER_VOICE[lang], text, codec, AbortSignal.timeout(PUBLIC_TIMEOUT_MS), lang);

/** The most calls speakTamil can make for a text: one for the public voice, and one a part if a preview model is tried first. */
export const mostCalls = (text: string) => 1 + (previewSettings() ? splitText(text).length : 0);

/** Reads Tamil text aloud as MP3: the preview model if one is set and working, otherwise the public one. */
export async function speakTamil(text: string): Promise<{ audio: Bytes; path: VoicePath }> {
  const preview = await speakPreview(text).catch(() => { mark({ fallback: true }); return null; });
  return preview ? { audio: preview, path: "preview" } : { audio: await speakPublic(text), path: "public" };
}
