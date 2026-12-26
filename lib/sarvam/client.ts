/** Shared HTTP for Sarvam calls. Server only: it reads the API key from the environment. */

import type { StepName } from "../app/fault";
import { logStep } from "../app/trace_log";

const BASE_URL = "https://api.sarvam.ai";
const REQUEST_TIMEOUT_MS = 60_000;

/** Carries only status and error code: response text could repeat document contents. */
export class SarvamError extends Error {
  constructor(
    readonly step: string,
    readonly status: number | null,
    readonly code: string | null = null,
  ) {
    super(`Sarvam ${step} failed (${[status ?? "no response", code].filter(Boolean).join(", ")})`);
    this.name = "SarvamError";
  }
}

/** No reply, a busy service or a fault on its side: the same request may work in a moment. */
export const mayPass = (error: unknown) =>
  error instanceof SarvamError && error.code !== "SARVAM_API_KEY_not_set" && (error.status === null || error.status === 429 || error.status >= 500);

const STEP: Record<string, StepName> = { extract: "upload", "extract status": "extract", "extract results": "extract", chat: "chat", listen: "stt", speech: "tts", translate: "translate" };
const OURS = ["invalid_json", "no_job_id", "job_failed", "job_rejected", "job_partially_completed", "no_transcript", "no_audio", "no_text", "reply_cut_off", "reply_not_json"];

/** The kind of failure, in our own words. Sarvam's code is not used, as we do not choose what is in it. */
export function causeOf(error: unknown): string {
  if (!(error instanceof SarvamError)) return "unexpected";
  if (error.code === "SARVAM_API_KEY_not_set") return "no_api_key";
  if (error.code && OURS.includes(error.code)) return error.code;
  if (error.status !== null) return "sarvam_error";
  return error.code === "TimeoutError" || error.code === "AbortError" ? "timed_out" : "no_connection";
}

function errorCode(body: unknown): string | null {
  const b = body as { error?: { code?: unknown }; code?: unknown } | null;
  const code = b?.error?.code ?? b?.code;
  return typeof code === "string" && /^[A-Za-z0-9_]{1,60}$/.test(code) ? code : null;
}

/** Pass a signal when someone is waiting and there is a fallback: it replaces the timeout and turns retries off. */
export async function sarvamFetch(step: string, path: string, init: RequestInit = {}): Promise<unknown> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new SarvamError(step, null, "SARVAM_API_KEY_not_set");
  for (let attempt = 0; ; attempt++) {
    const startedAt = performance.now();
    const log = (sarvam: number | null, failed?: SarvamError) => { if (STEP[step]) logStep(STEP[step], startedAt, { sarvam, error: failed ? causeOf(failed) : null }); };
    const fail = (status: number | null, code: string | null) => { const error = new SarvamError(step, status, code); log(status, error); return error; };
    let response: Response;
    try {
      response = await fetch(BASE_URL + path, {
        ...init,
        headers: { ...init.headers, "api-subscription-key": key },
        signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw fail(null, error instanceof Error ? error.name : null);
    }
    if (response.ok) {
      try {
        const reply: unknown = await response.json();
        log(response.status);
        return reply;
      } catch {
        throw fail(response.status, "invalid_json");
      }
    }
    const body = await response.json().catch(() => null);
    // 429 means the request was not accepted, so sending it again cannot create a second job.
    const failed = fail(response.status, errorCode(body));
    if (response.status !== 429 || attempt >= (init.signal ? 0 : 2)) throw failed;
    const wait = Number(response.headers.get("retry-after")) || 5;
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 30) * 1000));
  }
}
