"use client";
import { useEffect, useRef, useState } from "react";
import { startTalk, TalkError, type Talk, type TalkProblem, type TalkState } from "../lib/app/talk";
import { newTrace, reportFault } from "../lib/app/trace";
import { TALK, TALK_PROBLEM } from "../lib/app/strings";
import { useLang } from "./lang";

type State = "idle" | "starting" | TalkState | "ended" | "timeUp" | { problem: TalkProblem };

/** A spoken talk with our voice agent. Nothing opens the microphone or reaches Sarvam before the tap. */
export function TalkButton() {
  const { t } = useLang();
  const [state, setState] = useState<State>("idle");
  const [nearEnd, setNearEnd] = useState(false);
  const talk = useRef<Talk | null>(null);
  /** Changes with each tap, so a start that was cancelled cannot go on. */
  const turn = useRef(0);
  const on = state === "starting" || state === "listening" || state === "speaking";

  const end = () => { turn.current++; talk.current?.stop(); talk.current = null; };
  useEffect(() => {
    window.addEventListener("pagehide", end);
    return () => { window.removeEventListener("pagehide", end); end(); };
  }, []);

  async function start() {
    const mine = ++turn.current;
    const current = () => turn.current === mine;
    const trace = newTrace();
    setState("starting");
    setNearEnd(false);
    try {
      const started = await startTalk(trace, {
        onState: (now) => current() && setState(now),
        onNearEnd: () => current() && setNearEnd(true),
        onEnd: (timeUp) => current() && setState(timeUp ? "timeUp" : "ended"),
      }, () => !current());
      if (current()) talk.current = started;
    } catch (error) {
      if (!current()) return;
      const problem = error instanceof TalkError ? error.problem : "agent_failed";
      setState({ problem });
      void reportFault({ trace, step: problem.startsWith("mic") ? "mic" : "request", error: problem });
    }
  }

  return (
    <div className="talk">
      <p className="hint">{t(TALK.sent)}</p>
      <button type="button" className={on ? "main" : "main second"} onClick={on ? () => { end(); setState("ended"); } : start}>{t(on ? TALK.stop : TALK.start)}</button>
      <p role="status" className={on ? "talking" : "hint"}>{typeof state === "string" && state !== "idle" ? t(TALK[state]) : ""}</p>
      <p role="status" className="hint">{on && nearEnd ? t(TALK.nearEnd) : ""}</p>
      {typeof state === "object" && <p role="alert" className="error">{t(TALK_PROBLEM[state.problem])}</p>}
    </div>
  );
}
