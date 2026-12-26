/** The phone's side of tracing: the last few steps, in memory only, and a report when one fails. */
import { newTrace, VERSION, type Fault, type Load, type StepName } from "./fault";

export { newTrace };
export interface Step { trace: string; step: StepName; ms: number; /** The HTTP status, if there was an answer. */ status: number | null; error: Fault | null }

const MOST = 10;
let steps: readonly Step[] = [];
const watching = new Set<() => void>();
export const recentSteps = () => steps;
export function watchSteps(changed: () => void) {
  watching.add(changed);
  return () => void watching.delete(changed);
}
export function recordStep(step: Step): void {
  steps = [...steps, step].slice(-MOST);
  watching.forEach((changed) => changed());
}

/** The version this page was built from, which can be older than the server's. */
export function pageVersion(): string {
  const version = typeof document === "undefined" ? undefined : document.documentElement.dataset.version;
  return version && VERSION.test(version) ? version : "dev";
}

/** fetch, with the trace ID sent along and the step remembered. */
export async function tracedFetch(trace: string, step: StepName, url: string, init: RequestInit): Promise<Response> {
  const started = performance.now();
  let status: number | null = null;
  try {
    const response = await fetch(url, { ...init, headers: { ...init.headers, "x-trace": trace } });
    status = response.status;
    return response;
  } finally {
    recordStep({ trace, step, ms: Math.round(performance.now() - started), status, error: null });
  }
}

const TRY_AGAIN_MS = [5_000, 30_000];
/** Steps that make no request, so nothing else puts them in the list. */
const ON_PHONE: readonly StepName[] = ["photo", "mic", "rules", "store"];

/** Tells our server that a step failed: its trace ID, step, error code and version, and nothing else. */
export async function reportFault({ trace, step, error }: { trace: string; step: StepName; error: Fault }): Promise<void> {
  if (ON_PHONE.includes(step)) recordStep({ trace, step, ms: 0, status: null, error });
  await send("/api/fault", { trace, step, error, version: pageVersion() });
}

/** Tells our server how one download of a voice clip went. Never what was in it. */
export const reportLoad = (trace: string, startedAt: number, outcome: Load, attempt: 1 | 2): Promise<void> =>
  send("/api/voice_load", { trace, ms: Math.min(120_000, Math.round(performance.now() - startedAt)), outcome, attempt, version: pageVersion() });

async function send(url: string, report: object): Promise<void> {
  const body = JSON.stringify(report);
  // The fault may come with a bad connection, so it is worth more than one try.
  for (let attempt = 0; ; attempt++) {
    try {
      await fetch(url, { method: "POST", body, keepalive: true, signal: AbortSignal.timeout(10_000) });
      return;
    } catch {
      const wait = TRY_AGAIN_MS[attempt];
      if (wait === undefined) return;
      await new Promise((done) => setTimeout(done, wait));
    }
  }
}
