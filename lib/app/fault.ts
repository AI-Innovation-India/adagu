/** Tells our server that a result could not be shown, so it can be counted. Nothing else is sent. */
const TRY_AGAIN_MS = [5_000, 30_000];

export async function reportFault(): Promise<void> {
  // The fault may come with a bad connection, so it is worth more than one try.
  for (let attempt = 0; ; attempt++) {
    try {
      await fetch("/api/fault", { method: "POST", keepalive: true, signal: AbortSignal.timeout(10_000) });
      return;
    } catch {
      const wait = TRY_AGAIN_MS[attempt];
      if (wait === undefined) return;
      await new Promise((done) => setTimeout(done, wait));
    }
  }
}
