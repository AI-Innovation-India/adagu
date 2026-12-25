"use client";
import { useEffect, useRef, useState } from "react";
import { cached, cacheKey } from "../lib/app/store";
import { T } from "../lib/app/strings";
import { useLang } from "./lang";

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

/** The button that is speaking or about to, so that only one voice is heard at a time. */
let active: { stop: () => void } | null = null;

/** Speaks Tamil text. `about` names what it belongs to when a screen has several buttons.
 *  `auto` starts it without a press; if the browser refuses, the button is still there. */
export function PlayButton({ text, about, auto = false }: { text: string; about?: string; auto?: boolean }) {
  const { t } = useLang();
  const [state, setState] = useState<"idle" | "loading" | "playing" | "failed">("idle");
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
    const audio = (player.current ??= new Audio());
    audio.onended = () => setState("idle");
    try {
      if (!url.current) {
        setState("loading");
        const quiet = URL.createObjectURL(silence());
        audio.src = quiet;
        audio.onended = null;
        void audio.play().catch(() => {});
        const keyFor = (path: string) => cacheKey(`${path}\n${text}`);
        const blob = await cached([keyFor("preview"), keyFor("public")], async () => {
          const response = await fetch("/api/speak", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(45_000),
          });
          if (!response.ok) throw new Error("speech failed");
          const path = response.headers.get("X-Voice") === "preview" ? "preview" : "public";
          return { value: await response.blob(), key: keyFor(path) };
        }).finally(() => URL.revokeObjectURL(quiet));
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
      if (!gone.current) setState(blocked ? "idle" : "failed");
    }
  };
  useEffect(() => {
    if (!auto) return;
    const start = setTimeout(() => void press()); // a timer, so React's double mount in development starts it once
    return () => clearTimeout(start);
    // Once only, when it appears.
  }, []);
  const label = { idle: T.play, loading: T.preparingVoice, playing: T.stop, failed: T.play }[state];
  return (
    <>
      <button type="button" className="play" onClick={press} aria-disabled={state === "loading"} data-state={state}
        aria-label={about && `${t(label)}: ${about}`}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          {state === "playing" ? <rect x="5" y="5" width="14" height="14" fill="currentColor" /> : <path d="M7 4l13 8-13 8z" fill="currentColor" />}
        </svg>
        {t(label)}
      </button>
      {state === "failed" && <p role="alert" className="error">{t(T.voiceFailed)}</p>}
    </>
  );
}
