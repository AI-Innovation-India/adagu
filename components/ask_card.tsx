"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ask, AskError, canRecord, hear, MAX_SECONDS, record, type AskProblem, type Recording } from "../lib/app/ask";
import { askBody, MAX_QUESTION } from "../lib/app/ask_body";
import type { Result } from "../lib/app/result";
import { ASK_PROBLEM, fill, NOT_TOLD, T } from "../lib/app/strings";
import type { StepName } from "../lib/app/fault";
import { newTrace, reportFault } from "../lib/app/trace";
import type { SavedQuestion } from "../lib/app/demo_questions";
import { answerFrom, notToldLines, type Answer } from "../lib/rules/answer";
import { OtherAnswer, Sentences, useAnswerLang } from "./answer_lang";
import { useLang } from "./lang";
import { Law } from "./law";
import { PlayButton, stopVoice } from "./play_button";
import { useSite, useWords } from "./site";
import { TraceContext, TraceId } from "./trace";

type State = { at: "idle" | "starting" | "recording" | "hearing" | "asking" } | { at: "answered"; question: string; answer: Answer | null; aloud: boolean; trace: string } | { at: "failed"; problem: AskProblem; trace: string } | { at: "wait"; until: number; trace: string };

/** Counts down, then says it is time. No error: nothing went wrong. */
function Wait({ until, onReady }: { until: number; onReady: () => void }) {
  const { t } = useLang();
  const left = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds(left());
      if (left() > 0) return;
      clearInterval(timer);
      onReady();
    }, 250);
    return () => clearInterval(timer);
  }, [until]);
  return <p className="wait" role="timer" aria-live="off">{seconds > 0 ? fill(t(T.askWait), { n: seconds }) : t(T.askReady)}</p>;
}

/** What the voice says for an answer; null is a question the ticket does not answer. */
export const answerSpeech = (kind: Result["kind"], answer: Answer | null) => answer?.spoken ?? `${NOT_TOLD[kind].ta} ${T.askCan.ta}`;

/** Everything in it is in Tamil, as the answer is, whatever language the app is in. A law row here relies on the legal notice at the end of the result. */
export function AnswerView({ kind, answer, auto, live }: { kind: Result["kind"]; answer: Answer | null; auto?: boolean; live?: boolean }) {
  const { t } = useLang();
  const words = useWords();
  const { answerLang } = useAnswerLang();
  if (answerLang !== "ta") return <OtherAnswer to={answerLang} lines={answer ? answer.lines : notToldLines(kind)} laws={answer?.laws ?? []} about={t(T.askTitle)} auto={auto} live={live} />;
  return (
    <>
      {answer === null && <><p lang="ta" className="words">{NOT_TOLD[kind].ta}</p><p lang="ta">{T.askCan.ta}</p></>}
      {answer?.shown && <p lang="ta" className="words"><Sentences text={words(answer.shown)} /></p>}
      {answer?.laws.map((row) => <Law key={row.id} row={row} inTamil />)}
      <PlayButton text={words(answerSpeech(kind, answer), "spoken")} about={t(T.askTitle)} auto={auto} live={live} />
    </>
  );
}

/** Saved questions with the answers Sarvam really gave. The figures are still filled in from the result on screen. */
function SavedExamples({ result, saved }: { result: Result; saved: readonly SavedQuestion[] }) {
  const { t } = useLang();
  const words = useWords();
  // If the sample's details were edited, a saved answer and its voice no longer fit, so it is left out.
  const fitting = saved.flatMap((q) => {
    try {
      const answer = q.reply && answerFrom(result, q.reply);
      return words(answerSpeech(result.kind, answer), "spoken") === q.spoken ? [{ q, answer }] : [];
    } catch { return []; }
  });
  if (fitting.length === 0) return null;
  return (
    <div className="saved-examples">
      <p className="tag">{t(T.askSaved)}</p>
      <p className="hint">{t(T.askSavedHint)}</p>
      {fitting.map(({ q, answer }) => (
        <details key={q.audio}>
          <summary lang="ta">{q.ta}</summary>
          <div className="answer"><AnswerView kind={result.kind} answer={answer} /></div>
        </details>
      ))}
    </div>
  );
}

/** Ask about this ticket by voice or by typing. A spoken question gets a spoken answer. A sample has saved questions, and typing only. */
export function AskCard({ result, saved }: { result: Result; saved: readonly SavedQuestion[] }) {
  const { demo, demoOnly } = useSite();
  const { t } = useLang();
  if (demoOnly && saved.length === 0) return null;
  return (
    <section className="ask">
      <h2>{t(T.askTitle)}</h2>
      <SavedExamples result={result} saved={saved} />
      {!demoOnly && <AskLive result={result} sample={demo} />}
    </section>
  );
}

function AskLive({ result, sample }: { result: Result; sample: boolean }) {
  const { t } = useLang();
  const [state, setState] = useState<State>({ at: "idle" });
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [mic, setMic] = useState(false);
  const recording = useRef<Recording | null>(null);
  const gone = useRef(false);
  const outcome = useRef<HTMLDivElement>(null);

  useEffect(() => setMic(!sample && canRecord()), [sample]);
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
    if (["answered", "failed", "wait"].includes(state.at)) outcome.current?.scrollIntoView({ block: "start" });
  }, [state]);

  const show = (next: State) => { if (!gone.current) setState(next); };
  /** One trace ID for a question, from the microphone to the spoken answer. */
  const failed = (error: unknown, trace: string, step: StepName) => {
    const problem = error instanceof AskError ? error.problem : "ask_failed";
    void reportFault({ trace, step, error: problem });
    show(error instanceof AskError && problem === "too_many" ? { at: "wait", until: Date.now() + error.waitSeconds * 1000, trace } : { at: "failed", problem, trace });
  };
  const answer = async (question: string, aloud: boolean, trace: string) => {
    show({ at: "asking" });
    show({ at: "answered", question, answer: await ask(askBody(question, result), result, trace), aloud, trace });
  };
  const [ready, setReady] = useState(true);
  useEffect(() => setReady(state.at !== "wait"), [state]);
  const busy = ["starting", "hearing", "asking"].includes(state.at) || (state.at === "wait" && !ready);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const question = text.trim();
    if (busy || state.at === "recording" || !question) return;
    stopVoice();
    const trace = newTrace();
    answer(question, false, trace).catch((error: unknown) => failed(error, trace, "chat"));
  };
  const press = async () => {
    if (busy) return;
    if (state.at === "recording") return recording.current?.stop();
    stopVoice(); // or it would be recorded too
    setState({ at: "starting" });
    const trace = newTrace();
    try {
      const started = await record((audio) => {
        recording.current = null;
        if (!audio) return failed(new AskError("nothing_heard"), trace, "mic");
        show({ at: "hearing" });
        let step: StepName = "stt";
        hear(audio, trace).then((heard) => {
          if (gone.current) return;
          const question = heard.slice(0, MAX_QUESTION);
          setText(question); // so a word heard wrongly can be corrected
          step = "chat";
          return answer(question, true, trace);
        }).catch((error: unknown) => failed(error, trace, step));
      });
      if (gone.current) return started.discard();
      recording.current = started;
      setState({ at: "recording" });
    } catch (error) {
      failed(error, trace, "mic");
    }
  };

  const label = state.at === "recording" ? T.askStop : T.askSpeak;
  const status = { starting: T.askStarting, hearing: T.askHearing, asking: T.askThinking }[state.at as "starting"];
  return (
    <>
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
        <label htmlFor="question">{t(sample ? T.askLive : mic ? T.askOrType : T.askType)}</label>
        <input id="question" type="text" value={text} maxLength={MAX_QUESTION} placeholder={t(T.askExample)} autoComplete="off" enterKeyHint="send"
          disabled={busy || state.at === "recording"} onChange={(event) => setText(event.target.value)} />
        <button type="submit" disabled={busy || state.at === "recording" || !text.trim()}>{t(T.askSend)}</button>
      </form>
      <p className="hint">{t(sample ? T.askPrivacySample : T.askPrivacy)}</p>
      <div ref={outcome} className="outcome" aria-live="polite">
        {status && <p>{t(status)}</p>}
        {state.at === "wait" && <Wait key={state.until} until={state.until} onReady={() => setReady(true)} />}
        {state.at === "failed" && state.problem !== "daily_cap" && <p className="error">{t(ASK_PROBLEM[state.problem])}</p>}
        {state.at === "failed" && state.problem === "daily_cap" && (
          <div className="notice"><p lang="ta">{ASK_PROBLEM.daily_cap.ta}</p><p lang="en">{ASK_PROBLEM.daily_cap.en}</p>{!sample && <Link href="/demo" className="button">{t(T.trySample)}</Link>}</div>
        )}
        {(state.at === "failed" || state.at === "wait") && <TraceId id={state.trace} />}
        {state.at === "answered" && (
          <div className="answer">
            <p className="hint">{t(T.askYou)}: <span lang="ta">{state.question}</span></p>
            <TraceContext value={state.trace}><AnswerView key={state.question} kind={result.kind} answer={state.answer} auto={state.aloud} live /></TraceContext>
          </div>
        )}
      </div>
    </>
  );
}
