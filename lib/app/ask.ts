/** The phone's side of a question: record it, turn it into text, and get the answer. */
import { answerFrom, type Answer, type Reply } from "../rules/answer";
import type { TermLang } from "../rules/term";
import type { AskBody } from "./ask_body";
import { compareQuestion } from "./compare_question";
import type { Fault, StepName } from "./fault";
import { laterQuestion } from "./later_question";
import type { Result } from "./result";
import { tracedFetch } from "./trace";

export type AskProblem = "mic_blocked" | "mic_failed" | "nothing_heard" | "listen_failed" | "ask_failed" | "translate_failed" | "too_many" | "daily_cap";
export class AskError extends Error {
  /** waitSeconds: with too_many, how long until the server takes another question. */
  constructor(readonly problem: AskProblem, readonly waitSeconds = 0) { super(problem); }
}

/** Well under the 30 seconds that Sarvam's REST call accepts. */
export const MAX_SECONDS = 20;
const SHORTEST_MS = 500;
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

export const canRecord = () =>
  typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && TYPES.some((type) => MediaRecorder.isTypeSupported(type));

export interface Recording {
  /** Stops, and sends what was said. */
  stop: () => void;
  /** Stops and throws it away. */
  discard: () => void;
}

/** Starts the microphone. onDone gets the audio once it stops, by itself after MAX_SECONDS; null if it was too short. */
export async function record(onDone: (audio: Blob | null) => void): Promise<Recording> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch (error) {
    throw new AskError(error instanceof DOMException && error.name === "NotAllowedError" ? "mic_blocked" : "mic_failed");
  }
  const free = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const recorder = new MediaRecorder(stream, { mimeType: TYPES.find((type) => MediaRecorder.isTypeSupported(type))!, audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    let wanted = true;
    const started = Date.now();
    const stop = () => { if (recorder.state !== "inactive") recorder.stop(); };
    const timer = setTimeout(stop, MAX_SECONDS * 1000);
    recorder.ondataavailable = (event) => { if (event.data.size > 0) parts.push(event.data); };
    recorder.onstop = () => {
      clearTimeout(timer);
      free();
      if (wanted) onDone(Date.now() - started < SHORTEST_MS || parts.length === 0 ? null : new Blob(parts, { type: recorder.mimeType }));
    };
    recorder.start();
    return { stop, discard: () => { wanted = false; stop(); } };
  } catch {
    free();
    throw new AskError("mic_failed");
  }
}

async function send(trace: string, step: StepName, path: string, body: BodyInit, otherwise: AskProblem & Fault): Promise<unknown> {
  let response: Response;
  try {
    response = await tracedFetch(trace, step, path, { method: "POST", body, signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new AskError(otherwise);
  }
  const reply = (await response.json().catch(() => null)) as { error?: string } | null;
  if (response.ok && reply) return reply;
  if (response.status === 429) throw new AskError("too_many", Math.min(60, Math.max(1, Number(response.headers.get("retry-after")) || 60)));
  if (reply?.error === "daily_cap" || reply?.error === "demo_only") throw new AskError("daily_cap");
  throw new AskError(reply?.error === "nothing_heard" ? "nothing_heard" : otherwise);
}

export async function hear(audio: Blob, trace: string): Promise<string> {
  const { text } = (await send(trace, "stt", "/api/listen", audio, "listen_failed")) as { text?: unknown };
  if (typeof text !== "string" || !text) throw new AskError("listen_failed");
  return text;
}

/** One printed sentence in another language. Null when the translation did not pass the server's check. */
export async function translateTerm(text: string, to: TermLang, trace: string): Promise<string | null> {
  const { text: translated } = (await send(trace, "translate", "/api/translate", JSON.stringify({ text, to }), "translate_failed")) as { text?: unknown };
  if (translated !== null && typeof translated !== "string") throw new AskError("translate_failed");
  return translated;
}

/** Null when the ticket does not say. A question about a rate from elsewhere, paying on another day or not paying is answered here and not sent. The figures are filled in here, from the result on the screen. */
export async function ask(body: AskBody, result: Result, trace: string): Promise<Answer | null> {
  for (const answered of [compareQuestion, laterQuestion]) {
    const answer = answered(body.question, result);
    if (answer !== undefined) return answer;
  }
  const { answer } = (await send(trace, "chat", "/api/ask", JSON.stringify(body), "ask_failed")) as { answer?: Reply | null };
  if (answer === null) return null;
  try {
    return answerFrom(result, answer!);
  } catch {
    throw new AskError("ask_failed");
  }
}
