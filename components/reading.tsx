"use client";
import { useEffect, useRef, useState } from "react";
import { ReadError } from "../lib/app/photo";
import { READ_PROBLEM, T } from "../lib/app/strings";
import type { Text } from "../lib/rules/flags";
import { useLang } from "./lang";

/** Runs one read at a time and turns a failure into a message. Retrying is always the person's choice. */
export function useReader() {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Text | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const start = async (work: (signal: AbortSignal) => Promise<void>) => {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setProblem(null);
    try {
      await work(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) setProblem(error instanceof ReadError ? READ_PROBLEM[error.problem] : T.storageFailed);
    } finally {
      abort.current = null;
      setBusy(false);
    }
  };
  return { busy, problem: problem && t(problem), start, cancel: () => abort.current?.abort(), clear: () => setProblem(null) };
}

export function Reading({ reader }: { reader: ReturnType<typeof useReader> }) {
  const { t } = useLang();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="reading">
      <div role="status">
        <h1>{t(T.reading)}</h1>
        <p>{t(T.readingHint)}</p>
      </div>
      <p className="count" aria-hidden="true">{seconds} {t(T.seconds)}</p>
      <button type="button" onClick={reader.cancel}>{t(T.cancel)}</button>
    </div>
  );
}
