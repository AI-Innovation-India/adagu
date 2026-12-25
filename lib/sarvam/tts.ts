import { SarvamError, sarvamFetch } from "./client";

export const TTS_MODEL = "bulbul:v4-flash";
export type VoicePath = "preview" | "public";

/** Tamil voices. The two models do not accept the same ones. */
export const VOICE: Record<VoicePath, string> = { preview: "vijay_ta_narration", public: "thenmozhi_ta_customer" };
/** The public voice is slowed a little for an elderly listener. Slowing the preview voice made it sound flat. */
export const PACE: Record<VoicePath, number> = { preview: 1, public: 0.9 };
const PREVIEW_TIMEOUT_MS = 10_000;
const PUBLIC_TIMEOUT_MS = 30_000;
const PREVIEW_MAX_LENGTH = 500;

type Bytes = Uint8Array<ArrayBuffer>;
type Codec = "mp3" | "opus";

async function request(path: VoicePath, model: string, text: string, codec: Codec, signal: AbortSignal): Promise<Bytes> {
  // temperature and preprocessing belong to the public model. Amounts are already in words.
  const settings = path === "public" ? { temperature: 0.3, enable_preprocessing: false } : {};
  const reply = (await sarvamFetch("speech", "/text-to-speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text, language_code: "ta-IN", model, speaker: VOICE[path], pace: PACE[path], ...settings,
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

/** Null when no preview model is set. All parts share one 10 second limit. */
export async function speakPreview(text: string, codec: Codec = "mp3"): Promise<Bytes | null> {
  const model = process.env.SARVAM_TTS_MODEL?.trim();
  if (!model) return null;
  const signal = AbortSignal.timeout(PREVIEW_TIMEOUT_MS);
  const clips = await Promise.all(splitText(text).map((part) => request("preview", model, part, codec, signal)));
  return new Uint8Array(Buffer.concat(clips)); // MP3 and Ogg clips can be joined end to end
}

export const speakPublic = (text: string, codec: Codec = "mp3") =>
  request("public", TTS_MODEL, text, codec, AbortSignal.timeout(PUBLIC_TIMEOUT_MS));

/** The most calls speakTamil can make for a text: one for the public voice, and one a part if a preview model is tried first. */
export const mostCalls = (text: string) => 1 + (process.env.SARVAM_TTS_MODEL?.trim() ? splitText(text).length : 0);

/** Reads Tamil text aloud as MP3: the preview model if one is set and working, otherwise the public one. */
export async function speakTamil(text: string): Promise<{ audio: Bytes; path: VoicePath }> {
  const preview = await speakPreview(text).catch(() => null);
  return preview ? { audio: preview, path: "preview" } : { audio: await speakPublic(text), path: "public" };
}
