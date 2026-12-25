/** Shared HTTP for Sarvam calls. Server only: it reads the API key from the environment. */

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
    let response: Response;
    try {
      response = await fetch(BASE_URL + path, {
        ...init,
        headers: { ...init.headers, "api-subscription-key": key },
        signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new SarvamError(step, null, error instanceof Error ? error.name : null);
    }
    if (response.ok) {
      try {
        return await response.json();
      } catch {
        throw new SarvamError(step, response.status, "invalid_json");
      }
    }
    const body = await response.json().catch(() => null);
    // 429 means the request was not accepted, so sending it again cannot create a second job.
    if (response.status !== 429 || attempt >= (init.signal ? 0 : 2)) throw new SarvamError(step, response.status, errorCode(body));
    const wait = Number(response.headers.get("retry-after")) || 5;
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 30) * 1000));
  }
}
