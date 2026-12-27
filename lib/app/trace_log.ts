/**
 * Server only. One JSON line for each step of a request, found again by its trace ID.
 *
 * Every value is a number, a yes or no, or a word from a fixed list. Anything else is written as
 * "other", so no document content, question, transcript or address can get into a log by mistake.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { FAULTS, LOADS, newTrace, STEPS, TRACE, VERSION, type Load, type StepName } from "./fault";

const ROUTES = ["vision", "vision_poll", "ask", "listen", "speak", "translate", "explain", "fault", "fault_counts", "voice_load", "agent_quote", "agent_readback", "agent_session"] as const;
export type RouteName = (typeof ROUTES)[number];

const CODES: ReadonlySet<string> = new Set([
  ...FAULTS, ...LOADS,
  // our replies
  "bad_request", "unauthorized", "too_large", "too_long", "not_an_image", "demo_only", "ask_again", "speech_failed", "unexpected",
  // what went wrong with a call to Sarvam
  "sarvam_error", "timed_out", "no_connection", "no_api_key", "invalid_json", "no_job_id", "job_failed", "job_rejected",
  "job_partially_completed", "no_transcript", "no_audio", "no_text", "reply_cut_off", "reply_not_json",
  // why the model's choice or wording was not used
  "unusable_choice", "call_failed", "wrong_shape", "not_plain_tamil", "has_number", "forbidden_claim", "wrong_placeholders", "wrong_meaning",
  "empty", "changed_number", "other_script",
  "has_digit", "has_number_word", "unknown_placeholder", "missing_placeholder", "placeholder_misused",
]);
const code = (value: unknown) => (value === null || value === undefined ? null : typeof value === "string" && CODES.has(value) ? value : "other");
const whole = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null);

/** Vercel sets this for each deployment. */
export const appVersion = (): string => process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7).match(VERSION)?.[0] ?? "dev";

interface Trace { trace: string; route: RouteName; step: StepName; version: string; sarvam: number | null; error: unknown; cause: unknown; fallback: boolean; cap: boolean; rate_limit: boolean;
  /** The voice clip was already made, so Sarvam was not called. */ repeat: boolean;
  /** A phone's report of one download. */ load: { ms: number; outcome: Load; attempt: 1 | 2 } | null }
const current = new AsyncLocalStorage<Trace>();

type Line = Pick<Trace, "step" | "sarvam" | "error" | "cause" | "fallback"> & { ms: number };
function write(at: Trace, line: Line): void {
  const text = JSON.stringify({
    trace: TRACE.test(at.trace) ? at.trace : "other",
    route: ROUTES.includes(at.route) ? at.route : "other",
    step: STEPS.includes(line.step) ? line.step : "other",
    ms: whole(line.ms),
    sarvam: whole(line.sarvam),
    error: code(line.error),
    cause: code(line.cause),
    fallback: line.fallback === true,
    cap: at.cap === true,
    rate_limit: at.rate_limit === true,
    repeat: at.repeat === true,
    ...(line.step === "download" && at.load && { outcome: LOADS.includes(at.load.outcome) ? at.load.outcome : "other", attempt: at.load.attempt === 2 ? 2 : 1 }),
    version: VERSION.test(at.version) ? at.version : "other",
  });
  if (line.error || line.cause) console.error(text);
  else console.info(text);
}

/** Adds to what the request's own line will say. Does nothing in a script. */
export function mark(what: Partial<Omit<Trace, "route">>): void {
  Object.assign(current.getStore() ?? {}, what);
}

/** Writes the line for one step. `sarvam` is the HTTP status, null without an answer. */
export function logStep(step: StepName, startedAt: number, { sarvam = null, error = null, fallback = false }: { sarvam?: number | null; error?: string | null; fallback?: boolean } = {}): void {
  const at = current.getStore();
  if (!at) return;
  if (sarvam !== null) at.sarvam = sarvam;
  write(at, { step, ms: performance.now() - startedAt, sarvam, error, cause: null, fallback });
}

/** Gives the request a trace ID, the phone's if it sent one, and writes a line when it is answered. */
export const withTrace = <Rest extends unknown[]>(route: RouteName, handle: (request: Request, ...rest: Rest) => Promise<Response>) =>
  (request: Request, ...rest: Rest): Promise<Response> => {
    const sent = request.headers.get("x-trace") ?? "";
    const at: Trace = { trace: TRACE.test(sent) ? sent : newTrace(), route, step: "request", version: appVersion(), sarvam: null, error: null, cause: null, fallback: false, cap: false, rate_limit: false, repeat: false, load: null };
    return current.run(at, async () => {
      const startedAt = performance.now();
      let response: Response;
      try {
        response = await handle(request, ...rest);
        if (response.status >= 400) at.error ??= ((await response.clone().json().catch(() => null)) as { error?: unknown } | null)?.error ?? "unexpected";
      } catch {
        // Not passed on: Next would log the message, and it could hold a value.
        at.error = "unexpected";
        response = Response.json({}, { status: 500, headers: { "Cache-Control": "no-store" } });
      }
      response.headers.set("X-Trace", at.trace);
      write(at, { ...at, ms: at.load?.ms ?? performance.now() - startedAt });
      return response;
    });
  };
