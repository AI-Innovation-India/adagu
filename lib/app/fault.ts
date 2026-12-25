/** Tells our server that a result could not be shown, so it can be counted. Only the name of the fault is sent. */

/** result_error: a screen crashed. result_missing: nothing appeared after Confirm. */
export const FAULTS = ["result_error", "result_missing"] as const;
export type Fault = (typeof FAULTS)[number];

const TRY_AGAIN_MS = [5_000, 30_000];

export async function reportFault(event: Fault): Promise<void> {
  // The fault may come with a bad connection, so it is worth more than one try.
  for (let attempt = 0; ; attempt++) {
    try {
      await fetch("/api/fault", { method: "POST", body: JSON.stringify({ event }), keepalive: true, signal: AbortSignal.timeout(10_000) });
      return;
    } catch {
      const wait = TRY_AGAIN_MS[attempt];
      if (wait === undefined) return;
      await new Promise((done) => setTimeout(done, wait));
    }
  }
}
