"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ReadError, type Progress, type ReadProblem } from "../lib/app/photo";
import { READ_PROBLEM, STEP, T } from "../lib/app/strings";
import type { Lang } from "../lib/app/strings";
import type { Text } from "../lib/rules/flags";
import { useLang } from "./lang";
import { openScreen, useScreen } from "./nav";
import { newTrace, reportFault } from "../lib/app/trace";
import { TraceId } from "./trace";

type Work = (signal: AbortSignal, onProgress: (progress: Progress) => void) => Promise<void>;
const START: Progress = { step: "uploading", retrying: false };

/**
 * Runs one read at a time, on a screen of its own (?screen=reading). Going back from that screen
 * stops the read. A request with no answer is sent again by readPhotos; starting over after a
 * failure is the person's choice.
 */
export function useReader() {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(START);
  const [problem, setProblem] = useState<ReadProblem | "storage" | null>(null);
  const [trace, setTrace] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const last = useRef<Work | null>(null);
  const here = useScreen() === "reading";
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (here) return;
    abort.current?.abort();
    setProblem(null);
  }, [here]);

  const start = async (work: Work) => {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    last.current = work;
    setBusy(true);
    setProgress(START);
    setProblem(null);
    openScreen("reading");
    try {
      await work(controller.signal, setProgress);
    } catch (error) {
      if (controller.signal.aborted) return;
      const known = error instanceof ReadError;
      const id = (known ? error.trace : null) ?? newTrace();
      if (!known) void reportFault({ trace: id, step: "store", error: "storage_failed" }); // readPhotos reports its own
      setTrace(id);
      setProblem(known ? error.problem : "storage");
    } finally {
      abort.current = null;
      setBusy(false);
    }
  };
  return { busy, progress, problem, trace, shown: here && (busy || problem !== null), start, again: () => { if (last.current) void start(last.current); } };
}
export type Reader = ReturnType<typeof useReader>;

/** The line in the chosen language, with the other one under it. */
function Both({ text }: { text: Text }) {
  const { lang } = useLang();
  const other: Lang = lang === "ta" ? "en" : "ta";
  return <><h1 lang={lang}>{text[lang]}</h1><p lang={other}>{text[other]}</p></>;
}

/** Progress while reading, or what went wrong and what to do about it. */
export function Reading({ reader: { problem, progress, again, trace }, covered = false }: { covered?: boolean; reader: Pick<Reader, "problem" | "progress" | "again"> & Partial<Pick<Reader, "trace">> }) {
  const { t } = useLang();
  const goBack = () => window.history.back();
  if (problem) {
    const text = problem === "storage" ? T.storageFailed : READ_PROBLEM[problem];
    // Reading the same photo again would find nothing again, and be paid for again.
    const closed = problem === "live_off" || problem === "daily_cap";
    const retry = problem !== "nothing_found" && !closed;
    return (
      <div className="reading failed">
        <div role="alert" className={closed ? "notice" : "error"}><p lang="ta">{text.ta}</p><p lang="en">{text.en}</p></div>
        {covered && problem === "nothing_found" && <p className="notice">{t(T.coverCheck)}</p>}
        {trace && <TraceId id={trace} />}
        {retry && <button type="button" className="main" onClick={again}>{t(T.retry)}</button>}
        {closed
          ? <Link href="/demo" className="button main">{t(T.trySample)}</Link>
          : <button type="button" className={retry ? "wide" : "main"} onClick={goBack}>{t(T.changePhoto)}</button>}
      </div>
    );
  }
  const steps = Object.keys(STEP) as Progress["step"][];
  const at = steps.indexOf(progress.step);
  return (
    <div className="reading">
      <div role="status" data-step={progress.step}><Both text={STEP[progress.step]} /></div>
      <ol className="steps" aria-hidden="true">{steps.map((step, i) => <li key={step} className={i <= at ? "on" : ""} />)}</ol>
      <Seconds />
      <p>{t(T.readingHint)}</p>
      {progress.retrying && <div className="notice retrying" role="status"><p lang="ta">{T.retrying.ta}</p><p lang="en">{T.retrying.en}</p></div>}
      <button type="button" onClick={goBack}>{t(T.cancel)}</button>
    </div>
  );
}

function Seconds() {
  const { t } = useLang();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <p className="count" aria-hidden="true">{seconds} {t(T.seconds)}</p>;
}
