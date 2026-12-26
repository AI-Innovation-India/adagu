"use client";
import { createContext, useEffect, useState, useSyncExternalStore } from "react";
import { newTrace, pageVersion, recentSteps, reportFault, watchSteps, type Step } from "../lib/app/trace";
import type { Fault, StepName } from "../lib/app/fault";

/** The trace that everything inside belongs to, such as the voice of an answer. Null starts a new one each time. */
export const TraceContext = createContext<string | null>(null);

/** Small text on an error, to read out when asking for help. */
export const TraceId = ({ id }: { id: string }) => <p className="trace" lang="en">trace {id}</p>;

/** For an error that belongs to no request: reports it once and shows its trace ID. */
export function FaultTrace({ step, error }: { step: StepName; error: Fault }) {
  const [id] = useState(newTrace);
  useEffect(() => void reportFault({ trace: id, step, error }), []);
  return <TraceId id={id} />;
}

const NONE: readonly Step[] = [];
/** Opened with ?debug=1, and stays until the page is reloaded without it. In memory only. */
export function DebugPanel() {
  const [on, setOn] = useState(false);
  const steps = useSyncExternalStore(watchSteps, recentSteps, () => NONE);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("debug") === "1") setOn(true); }, []);
  if (!on) return null;
  return (
    <details open className="debug" lang="en">
      <summary>Debug · version {pageVersion()}</summary>
      {steps.length === 0 ? <p>No steps yet.</p> : (
        <table>
          <thead><tr><th>Trace</th><th>Step</th><th>ms</th><th>Status</th></tr></thead>
          <tbody>{steps.map((s, i) => <tr key={i}><td>{s.trace}</td><td>{s.step}</td><td>{s.ms}</td><td>{[s.status, s.error].filter((x) => x !== null).join(" ") || (s.step === "rules" ? "ok" : "no answer")}</td></tr>)}</tbody>
        </table>
      )}
    </details>
  );
}
