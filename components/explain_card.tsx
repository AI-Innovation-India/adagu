"use client";
import { useEffect, useRef, useState } from "react";
import type { Result } from "../lib/app/result";
import { cached, cacheKey } from "../lib/app/store";
import { T } from "../lib/app/strings";
import { checkSentences, explainBody, explanationFor, fillIn, templateSentences } from "../lib/rules/explanation";
import { useLang } from "./lang";

const post = (path: string, body: unknown, timeout: number) =>
  fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });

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

/** The answer in a few Tamil sentences, with a play button. Always Tamil, whatever the screen language. */
export function ExplainCard({ result }: { result: Result }) {
  const { t } = useLang();
  const explanation = explanationFor(result);
  const body = explanation && JSON.stringify(explainBody(explanation));
  const [wording, setWording] = useState<{ body: string; sentences: string[]; source: string } | null>(null);

  useEffect(() => {
    if (!explanation || !body) return;
    let current = true;
    const template = { body, sentences: templateSentences(explanation.case), source: "template" };
    const ask = async () => {
      const key = await cacheKey("text", body);
      return cached([key], async () => {
        const response = await post("/api/explain", JSON.parse(body), 12_000);
        const reply = (await response.json()) as { sentences?: unknown; source?: string };
        const checked = checkSentences(explanation.case, reply.sentences);
        const used = response.ok && reply.source === "model" && checked.ok;
        return { value: used ? { body, sentences: checked.sentences, source: "model" } : template, key: used ? key : null };
      });
    };
    ask().catch(() => template).then((value) => { if (current) setWording(value); });
    return () => { current = false; };
    // body holds everything that explanation is made of.
  }, [body]);

  if (!explanation) return null;
  const ready = wording?.body === body ? wording : null;
  return (
    <section className="explain" data-source={ready?.source} aria-busy={!ready}>
      <h2>{t(T.explain)}</h2>
      {ready
        ? <>
            <p lang="ta" className="words">{fillIn(ready.sentences, explanation, "shown")}</p>
            <PlayButton key={fillIn(ready.sentences, explanation, "spoken")} text={fillIn(ready.sentences, explanation, "spoken")} />
          </>
        : <p role="status">{t(T.explaining)}</p>}
    </section>
  );
}

function PlayButton({ text }: { text: string }) {
  const { t } = useLang();
  const [state, setState] = useState<"idle" | "loading" | "playing" | "failed">("idle");
  const player = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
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
    const audio = (player.current ??= new Audio());
    audio.onended = () => setState("idle");
    try {
      if (!url.current) {
        setState("loading");
        const quiet = URL.createObjectURL(silence());
        audio.src = quiet;
        audio.onended = null;
        void audio.play().catch(() => {});
        const keyFor = (path: string) => cacheKey("audio", `${path}\n${text}`);
        const blob = await cached([await keyFor("preview"), await keyFor("public")], async () => {
          const response = await post("/api/speak", { text }, 45_000);
          if (!response.ok) throw new Error("speech failed");
          const path = response.headers.get("X-Voice") === "preview" ? "preview" : "public";
          return { value: await response.blob(), key: await keyFor(path) };
        }).finally(() => URL.revokeObjectURL(quiet));
        if (gone.current) return;
        url.current = URL.createObjectURL(blob);
        audio.src = url.current;
        audio.onended = () => setState("idle");
      }
      audio.currentTime = 0;
      await audio.play();
      setState("playing");
    } catch (error) {
      // The browser blocked it because the wait was too long: the audio is ready, so one more tap plays it.
      const blocked = error instanceof DOMException && error.name === "NotAllowedError";
      if (!gone.current) setState(blocked ? "idle" : "failed");
    }
  };
  const label = { idle: T.play, loading: T.preparingVoice, playing: T.stop, failed: T.play }[state];
  return (
    <>
      <button type="button" className="play" onClick={press} aria-disabled={state === "loading"} data-state={state}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          {state === "playing" ? <rect x="5" y="5" width="14" height="14" fill="currentColor" /> : <path d="M7 4l13 8-13 8z" fill="currentColor" />}
        </svg>
        {t(label)}
      </button>
      {state === "failed" && <p role="alert" className="error">{t(T.voiceFailed)}</p>}
    </>
  );
}
