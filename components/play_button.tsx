"use client";
import Link from "next/link";
import { useContext, useEffect, useRef, useState } from "react";
import type { Fault } from "../lib/app/fault";
import { cached, cacheKey } from "../lib/app/store";
import { T } from "../lib/app/strings";
import { newTrace, reportFault, reportLoad, tracedFetch } from "../lib/app/trace";
import type { Text } from "../lib/rules/flags";
import type { AnswerText } from "../lib/rules/translated";
import { useLang } from "./lang";
import { useSite } from "./site";
import { TraceContext, TraceId } from "./trace";

/** A moment of silence as a WAV. Played inside the tap, it lets iPhones play the real audio once that arrives. */
function silence(): Blob {
  const samples = 800;
  const head = new DataView(new ArrayBuffer(44));
  const word = (at: number, text: string) => [...text].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); head.setUint32(4, 36 + samples, true); word(8, "WAVEfmt ");
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true); // plain PCM, one channel
  head.setUint32(24, 8000, true); head.setUint32(28, 8000, true); head.setUint16(32, 1, true); head.setUint16(34, 8, true);
  word(36, "data"); head.setUint32(40, samples, true);
  return new Blob([head, new Uint8Array(samples).fill(128)], { type: "audio/wav" });
}

type SpokenLang = "ta" | AnswerText["lang"];

class VoiceError extends Error {
  constructor(readonly shown: Text, readonly code: Fault = "voice_failed") { super("no voice"); }
}

export const VOICE_WAIT_MS = 15_000;
const PAUSE_MS = 1_000;

/** Downloads a whole clip before any of it is played. If that stalls or the connection drops, it asks once more;
 *  the server then sends the clip it already has. An answer that is an error is not asked for again. */
export async function download(trace: string, url: string, init: RequestInit = {}): Promise<{ response: Response; blob: Blob | null }> {
  for (const attempt of [1, 2] as const) {
    const started = performance.now();
    try {
      const response = await tracedFetch(trace, "tts", url, { ...init, signal: AbortSignal.timeout(VOICE_WAIT_MS) });
      const blob = response.ok ? await response.blob() : null;
      void reportLoad(trace, started, blob ? "loaded" : "refused", attempt);
      return { response, blob };
    } catch (error) {
      void reportLoad(trace, started, error instanceof DOMException && error.name === "TimeoutError" ? "timed_out" : "no_connection", attempt);
      if (attempt === 1) await new Promise((done) => setTimeout(done, PAUSE_MS));
    }
  }
  throw new VoiceError(T.voiceNotLoaded);
}

/** From this phone's cache or the server. A demo screen has only its saved files and never asks the server to speak. */
async function voiceFor(text: string, saved: Record<string, string> | null, lang: SpokenLang, trace: string): Promise<Blob> {
  if (saved) {
    const file = saved[text];
    if (!file) throw new VoiceError(T.demoNoVoice);
    const { blob } = await download(trace, `/demo-files/${file}`);
    if (!blob) throw new VoiceError(T.voiceFailed);
    return blob;
  }
  const keyFor = (path: string) => cacheKey(`${path}\n${text}`);
  return cached([keyFor("preview"), keyFor("public")], async () => {
    const { response, blob } = await download(trace, "/api/speak", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lang === "ta" ? { text } : { text, lang }),
    });
    if (response.status === 503 && (await response.json().catch(() => null))?.error === "daily_cap") throw new VoiceError(T.voiceCap, "daily_cap");
    if (!blob) throw response.status === 429 ? new VoiceError(T.tooMany, "too_many") : new VoiceError(T.voiceFailed);
    const path = response.headers.get("X-Voice") === "preview" ? "preview" : "public";
    return { value: blob, key: keyFor(path) };
  });
}

/** The button that is speaking or about to, so that only one voice is heard at a time. */
let active: { stop: () => void } | null = null;
/** Silences whatever is speaking, or about to. */
export function stopVoice() {
  active?.stop();
  active = null;
}

/** Speaks Tamil text, or a translated answer in `lang`. `about` names what it belongs to when a screen has several buttons.
 *  `live` asks the server even on a demo screen, for a live answer that has no saved voice.
 *  `auto` starts it without a press; if the browser refuses, the button is still there. */
export function PlayButton({ text, about, auto = false, live = false, lang = "ta" }: { text: string; lang?: SpokenLang; about?: string; auto?: boolean; live?: boolean }) {
  const { t } = useLang();
  const site = useSite();
  const { demoOnly } = site;
  const voice = live ? null : site.voice;
  const silent = demoOnly && !voice; // the switch is on, so there is nothing to ask for a voice
  const [problem, setProblem] = useState<Text>(T.voiceFailed);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "failed">("idle");
  const within = useContext(TraceContext);
  const [trace, setTrace] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const gone = useRef(false);
  const me = useRef({ stop: () => { player.current?.pause(); setState((s) => (s === "playing" ? "idle" : s)); } });
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (active === me.current) active = null;
      player.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);

  const press = async () => {
    if (state === "loading") return;
    if (state === "playing") {
      player.current?.pause();
      return setState("idle");
    }
    if (active !== me.current) active?.stop();
    active = me.current;
    const id = within ?? newTrace();
    const audio = (player.current ??= new Audio());
    audio.onended = () => setState("idle");
    try {
      if (!url.current) {
        setState("loading");
        const quiet = URL.createObjectURL(silence());
        audio.src = quiet;
        audio.onended = null;
        void audio.play().catch(() => {});
        const blob = await voiceFor(text, voice, lang, id).finally(() => URL.revokeObjectURL(quiet));
        if (gone.current) return;
        url.current = URL.createObjectURL(blob);
        audio.src = url.current;
        audio.onended = () => setState("idle");
      }
      if (active !== me.current) return setState("idle"); // another button was pressed meanwhile; this audio is kept
      audio.currentTime = 0;
      await audio.play();
      setState("playing");
    } catch (error) {
      // The browser blocked it because the wait was too long: the audio is ready, so one more tap plays it.
      const blocked = error instanceof DOMException && error.name === "NotAllowedError";
      if (gone.current) return;
      setProblem(error instanceof VoiceError ? error.shown : T.voiceFailed);
      setState(blocked ? "idle" : "failed");
      if (blocked) return;
      setTrace(id);
      void reportFault({ trace: id, step: "tts", error: error instanceof VoiceError ? error.code : "voice_failed" });
    }
  };
  useEffect(() => {
    if (!auto || silent) return;
    const start = setTimeout(() => void press()); // a timer, so React's double mount in development starts it once
    return () => clearTimeout(start);
    // Once only, when it appears.
  }, []);
  if (silent) return null;
  const label = { idle: T.play, loading: T.loadingVoice, playing: T.stop, failed: T.play }[state];
  return (
    <>
      <button type="button" className="play" onClick={press} aria-disabled={state === "loading"} data-state={state}
        aria-label={about && `${t(label)}: ${about}`}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          {state === "playing" ? <rect x="5" y="5" width="14" height="14" fill="currentColor" /> : <path d="M7 4l13 8-13 8z" fill="currentColor" />}
        </svg>
        {t(label)}
      </button>
      {state === "failed" && problem === T.voiceNotLoaded && <div role="alert" className="error"><p lang="ta">{problem.ta}</p><p lang="en">{problem.en}</p></div>}
      {state === "failed" && problem !== T.voiceCap && problem !== T.voiceNotLoaded && <p role="alert" className="error">{t(problem)}</p>}
      {state === "failed" && problem === T.voiceCap && (
        <div role="alert" className="notice"><p lang="ta">{problem.ta}</p><p lang="en">{problem.en}</p><Link href="/demo" className="button">{t(T.trySample)}</Link></div>
      )}
      {state === "failed" && trace && <TraceId id={trace} />}
    </>
  );
}
