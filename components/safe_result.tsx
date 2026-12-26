"use client";
import { Component, useEffect, useState, type ReactNode } from "react";
import type { SavedQuestion } from "../lib/app/demo_questions";
import type { Rate } from "../lib/rules/interest";
import { confirmDraft, type Draft } from "../lib/app/draft";
import { resultFor } from "../lib/app/result";
import { RULE_PROBLEM, T } from "../lib/app/strings";
import { newTrace, recordStep, reportFault } from "../lib/app/trace";
import { useLang } from "./lang";
import { ResultView } from "./result_view";
import { TraceId } from "./trace";

/** Shown in place of a result that failed. */
export function ResultFault({ onRecalculate, trace }: { onRecalculate: () => void; trace: string }) {
  const { t } = useLang();
  return (
    <section className="result-fault">
      <p role="alert" className="error">{t(T.resultFault)}</p>
      <TraceId id={trace} />
      <button type="button" className="main" onClick={onRecalculate}>{t(T.recalculate)}</button>
    </section>
  );
}

/** React only offers this as a class. The error itself is neither shown nor sent, as it could hold a value. */
export class Catch extends Component<{ fallback: ReactNode; onFault: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onFault(); }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

interface Props {
  draft: Draft;
  asOf: string;
  speak: boolean;
  /** Saved questions, on a sample. */
  saved?: readonly SavedQuestion[];
  /** A rate to compare with in one tap, on a sample. */
  example?: Rate;
  /** Called once a result or a message about it is on the screen. */
  onSettled?: () => void;
}

/** Works everything out from the confirmed details, so that a failure in any step is caught above it. */
export function Worked({ draft, asOf, speak, saved, example, onSettled }: Props) {
  const { t } = useLang();
  useEffect(() => onSettled?.(), [onSettled]);
  const startedAt = performance.now();
  const checked = confirmDraft(draft, asOf);
  if (!checked.ok) throw new Error("confirmed details no longer pass the check");
  const worked = resultFor(checked.facts, asOf);
  const ms = Math.round(performance.now() - startedAt);
  useEffect(() => recordStep({ trace: newTrace(), step: "rules", ms, status: null, error: null }), [draft, asOf]);
  return worked.ok
    ? <ResultView result={worked.result} speak={speak} saved={saved} example={example} />
    : <p role="alert" className="error">{t(RULE_PROBLEM[worked.problem])}</p>;
}

/** Its children, or a message with a button that starts them afresh. Never a blank. Each failure is counted. */
export function Recover({ children, onFault }: { children: ReactNode; onFault?: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [trace, setTrace] = useState(newTrace);
  return (
    <Catch key={attempt} fallback={<ResultFault trace={trace} onRecalculate={() => { setTrace(newTrace()); setAttempt((n) => n + 1); }} />}
      onFault={() => { onFault?.(); void reportFault({ trace, step: "rules", error: "result_error" }); }}>
      {children}
    </Catch>
  );
}

export const SafeResult = (props: Props) => <Recover onFault={props.onSettled}><Worked {...props} /></Recover>;
