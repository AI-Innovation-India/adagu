/** Server only. Lets a retried upload share a reading already paid for. */
import { createHash } from "node:crypto";

export const KEEP_MS = 10 * 60_000;
const MOST = 200;

/**
 * Readings under way or finished in the last 10 minutes, in this server process's memory only:
 * the fields, never the photos. Another process, or this one after a restart, does not have
 * them, so a retry that lands there is read, and paid for, again.
 */
const kept = new Map<string, { work: Promise<unknown>; until: number }>();

/** The ID alone is not enough to be given a reading: the same photos must come with it. */
export function readingKey(id: string, kind: string, pages: Uint8Array[]): string {
  const hash = createHash("sha256").update(`${id} ${kind}`);
  for (const page of pages) hash.update(` ${page.byteLength} `).update(page);
  return hash.digest("hex");
}

/** Runs the work once per key. A failure is forgotten at once, so trying again really tries again. */
export function once<T>(key: string, work: () => Promise<T>): { result: Promise<T>; shared: boolean } {
  const had = kept.get(key);
  if (had && had.until > Date.now()) return { result: had.work as Promise<T>, shared: true };
  const entry = { work: work(), until: Infinity };
  const forget = () => { if (kept.get(key) === entry) kept.delete(key); };
  kept.set(key, entry);
  if (kept.size > MOST) kept.delete(kept.keys().next().value!);
  entry.work.then(() => {
    entry.until = Date.now() + KEEP_MS;
    setTimeout(forget, KEEP_MS).unref();
  }, forget);
  return { result: entry.work, shared: false };
}
