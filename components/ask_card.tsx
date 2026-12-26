"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ask, AskError, canRecord, hear, MAX_SECONDS, record, type AskProblem, type Recording } from "../lib/app/ask";
import { askBody, MAX_QUESTION } from "../lib/app/ask_body";
import type { Result } from "../lib/app/result";
import { ASK_PROBLEM, fill, NOT_TOLD, T } from "../lib/app/strings";
import type { Answer } from "../lib/rules/answer";
import { LEGAL_NOTICE } from "../lib/rules/laws";
import { useLang } from "./lang";
import { Law } from "./law";
import { PlayButton, stopVoice } from "./play_button";

type State = { at: "idle" | "starting" | "recording" | "hearing" | "asking" } | { at: "answered"; question: string; answer: Answer | null; aloud: boolean } | { at: "failed"; problem: AskProblem };

/** Ask about this ticket by voice or by typing. A spoken question gets a spoken answer. */
export function AskCard({ result }: { result: Result }) {
  const { t, lang } = useLang();
  const [state, setState] = useState<State>({ at: "idle" });
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [mic, setMic] = useState(false);
  const recording = useRef<Recording | null>(null);
  const gone = useRef(false);
  const outcome = useRef<HTMLDivElement>(null);

  useEffect(() => setMic(canRecord()), []);
  useEffect(() => {
    gone.current = false;
    const drop = () => { recording.current?.discard(); recording.current = null; };
    // A phone that is put away must not go on listening.
    const hidden = () => { if (document.hidden && recording.current) { drop(); setState({ at: "idle" }); } };
    document.addEventListener("visibilitychange", hidden);
    return () => { gone.current = true; drop(); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  useEffect(() => {
    if (state.at !== "recording") return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state.at]);

  // On a small phone the answer would otherwise appear below the screen or behind the bar.
  useEffect(() => {
    if (state.at === "answered" || state.at === "failed") outcome.current?.scrollIntoView({ block: "start" });
  }, [state]);

  const show = (next: State) => { if (!gone.current) setState(next); };
  const failed = (error: unknown) => show({ at: "failed", problem: error instanceof AskError ? error.problem : "ask_failed" });
  const answer = async (question: string, aloud: boolean) => {
    show({ at: "asking" });
    show({ at: "answered", question, answer: await ask(askBody(question, result), result), aloud });
  };
  const busy = ["starting", "hearing", "asking"].includes(state.at);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const question = text.trim();
    if (busy || state.at === "recording" || !question) return;
    stopVoice();
    answer(question, false).catch(failed);
  };
  const press = async () => {
    if (busy) return;
    if (state.at === "recording") return recording.current?.stop();
    stopVoice(); // or it would be recorded too
    setState({ at: "starting" });
    try {
      const started = await record((audio) => {
        recording.current = null;
        if (!audio) return failed(new AskError("nothing_heard"));
        show({ at: "hearing" });
        hear(audio).then((heard) => {
          if (gone.current) return;
          const question = heard.slice(0, MAX_QUESTION);
          setText(question); // so a word heard wrongly can be corrected
          return answer(question, true);
        }).catch(failed);
      });
      if (gone.current) return started.discard();
      recording.current = started;
      setState({ at: "recording" });
    } catch (error) {
      failed(error);
    }
  };

  const label = state.at === "recording" ? T.askStop : T.askSpeak;
  const status = { starting: T.askStarting, hearing: T.askHearing, asking: T.askThinking }[state.at as "starting"];
  const notTold = NOT_TOLD[result.kind];
  return (
    <section className="ask">
      <h2>{t(T.askTitle)}</h2>
      {mic && (
        <button type="button" className="main" onClick={press} aria-disabled={busy} data-state={state.at}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            {state.at === "recording" ? <rect x="5" y="5" width="14" height="14" fill="currentColor" />
              : <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11v1a6 6 0 0 0 12 0v-1M12 18v3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
          </svg>
          {t(label)}
        </button>
      )}
      {state.at === "recording" && <p className="count" role="timer" aria-live="off">{fill(t(T.askSeconds), { n: Math.min(seconds, MAX_SECONDS), most: MAX_SECONDS })}</p>}
      <form onSubmit={submit}>
        <label htmlFor="question">{t(mic ? T.askOrType : T.askType)}</label>
        <input id="question" type="text" value={text} maxLength={MAX_QUESTION} placeholder={t(T.askExample)} autoComplete="off" enterKeyHint="send"
          disabled={busy || state.at === "recording"} onChange={(event) => setText(event.target.value)} />
        <button type="submit" disabled={busy || state.at === "recording" || !text.trim()}>{t(T.askSend)}</button>
      </form>
      <p className="hint">{t(T.askPrivacy)}</p>
      <div ref={outcome} className="outcome" aria-live="polite">
        {status && <p>{t(status)}</p>}
        {state.at === "failed" && state.problem !== "daily_cap" && <p className="error">{t(ASK_PROBLEM[state.problem])}</p>}
        {state.at === "failed" && state.problem === "daily_cap" && (
          <div className="notice"><p lang="ta">{ASK_PROBLEM.daily_cap.ta}</p><p lang="en">{ASK_PROBLEM.daily_cap.en}</p><Link href="/demo" className="button">{t(T.trySample)}</Link></div>
        )}
        {state.at === "answered" && (
          <div className="answer">
            <p className="hint">{t(T.askYou)}: <span lang="ta">{state.question}</span></p>
            {state.answer === null && <><p className="words">{t(notTold)}</p><p>{t(T.askCan)}</p></>}
            {state.answer?.shown && <p lang="ta" className="words">{state.answer.shown}</p>}
            {state.answer?.laws.map((row) => <Law key={row.id} row={row} />)}
            {state.answer && state.answer.laws.length > 0 && <p className="legal">{LEGAL_NOTICE[lang]}</p>}
            <PlayButton key={state.question} text={state.answer?.spoken ?? `${notTold.ta} ${T.askCan.ta}`} about={t(T.askTitle)} auto={state.aloud} />
          </div>
        )}
      </div>
    </section>
  );
}
