import { SarvamError, sarvamFetch } from "./client";

export const STT_MODEL = "saaras:v4";
/** The REST call refuses audio over 30 seconds. The phone stops recording at MAX_SECONDS in lib/app/ask.ts. */
export const REST_LIMIT_SECONDS = 30;
const TIMEOUT_MS = 20_000;
/** Words from pawn tickets that are easily misheard. They only nudge the model. */
export const KEYTERMS = ["அடகு", "சீட்டு", "மீட்க", "வட்டி", "அசல்", "ஏலம்", "கடைசித் தேதி", "நகைக்கடன்", "கட்டணும்"];

export type AudioType = "audio/webm" | "audio/mp4" | "audio/ogg" | "audio/wav";

/** What the bytes are, whatever the phone says they are. */
export function audioType(bytes: Uint8Array): AudioType | null {
  const at = (from: number, text: string) => [...text].every((c, i) => bytes[from + i] === c.charCodeAt(0));
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "audio/webm";
  if (at(4, "ftyp")) return "audio/mp4";
  if (at(0, "OggS")) return "audio/ogg";
  return at(0, "RIFF") && at(8, "WAVE") ? "audio/wav" : null;
}

/** Tamil speech to text. An empty string means nothing was heard. */
export async function transcribe(audio: Uint8Array<ArrayBuffer>, type: AudioType): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([audio], { type }), `question.${type.slice(6)}`);
  form.append("model", STT_MODEL);
  form.append("mode", "transcribe");
  form.append("language_code", "ta-IN");
  form.append("keyterms", JSON.stringify(KEYTERMS));
  const reply = (await sarvamFetch("listen", "/speech-to-text", { method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS) })) as { transcript?: unknown } | null;
  if (typeof reply?.transcript !== "string") throw new SarvamError("listen", 200, "no_transcript");
  return reply.transcript.trim();
}
