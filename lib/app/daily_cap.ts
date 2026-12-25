/**
 * Server only. How many live Sarvam calls the whole app may make in one day in India.
 *
 * The count is in Vercel's Runtime Cache: shared by every server process in the region, and free
 * on the Hobby plan. It is not a true counter. Two calls at the very same moment can be counted as
 * one, and Vercel may drop an entry early, so each process also remembers the highest count it has
 * seen. If the cache cannot be reached, that memory alone does the counting.
 */
import { getCache } from "@vercel/functions";
import { todayInIndia } from "./result";

export type Capped = "vision" | "voice" | "chat";
const CAPS = {
  vision: { name: "DAILY_VISION_CAP", normal: 60 },
  voice: { name: "DAILY_VOICE_CAP", normal: 200 },
  chat: { name: "DAILY_CHAT_CAP", normal: 100 },
} as const;
const KEEP_S = 2 * 24 * 60 * 60;
const KEEP_KEY_S = 60 * 60;

/** 0 turns the calls off. Anything that is not a whole number means the normal cap. */
export function capFor(what: Capped): number {
  const set = process.env[CAPS[what].name]?.trim() ?? "";
  return /^\d{1,7}$/.test(set) ? Number(set) : CAPS[what].normal;
}

const seen = new Map<string, number>();
let queue: Promise<unknown> = Promise.resolve();

async function read(key: string): Promise<unknown> {
  try { return await getCache().get(key); } catch { return undefined; }
}
async function write(key: string, value: unknown, ttl: number): Promise<void> {
  try { await getCache().set(key, value, { ttl }); } catch { /* this process still remembers */ }
}

async function take(what: Capped, calls: number, once?: string): Promise<boolean> {
  const onceKey = once && `adagu-counted:${once}`;
  if (onceKey && (await read(onceKey)) === true) return true;
  const key = `adagu-calls:${todayInIndia()}:${what}`;
  const shared = await read(key);
  const before = Math.max(typeof shared === "number" ? shared : 0, seen.get(key) ?? 0);
  const cap = capFor(what);
  if (before + calls > cap) {
    console.info(`daily ${what}: ${before}/${cap}, refused`);
    return false;
  }
  for (const old of seen.keys()) if (!old.includes(todayInIndia())) seen.delete(old);
  seen.set(key, before + calls);
  await write(key, before + calls, KEEP_S);
  if (onceKey) await write(onceKey, true, KEEP_KEY_S);
  console.info(`daily ${what}: ${before + calls}/${cap}`);
  return true;
}

/**
 * Counts calls about to be made, or returns false when the day's cap has no room for them.
 * With `once`, the same thing sent again is let through without being counted again.
 */
export function allowToday(what: Capped, calls = 1, once?: string): Promise<boolean> {
  const mine = queue.then(() => take(what, calls, once)); // one at a time within this process
  queue = mine.catch(() => {});
  return mine;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const FAULT_DAYS = 7;
const faultKey = (day: string) => `adagu-faults:${day}`;

/** One more time that a result could not be shown. A number per day is all that is kept. */
export function countFault(): Promise<void> {
  const mine = queue.then(async () => {
    const day = todayInIndia();
    const shared = await read(faultKey(day));
    const count = Math.max(typeof shared === "number" ? shared : 0, seen.get(faultKey(day)) ?? 0) + 1;
    seen.set(faultKey(day), count);
    await write(faultKey(day), count, FAULT_DAYS * DAY_MS / 1000);
    console.info(`result faults today: ${count}`);
  });
  queue = mine.catch(() => {});
  return mine;
}

/** The count for each of the last 7 days in India, today first. */
export async function faultCounts(now = Date.now()): Promise<Record<string, number>> {
  const days = Array.from({ length: FAULT_DAYS }, (_, i) => todayInIndia(new Date(now - i * DAY_MS)));
  const counts = await Promise.all(days.map(async (day) => {
    const shared = await read(faultKey(day));
    return Math.max(typeof shared === "number" ? shared : 0, seen.get(faultKey(day)) ?? 0);
  }));
  return Object.fromEntries(days.map((day, i) => [day, counts[i]!]));
}

export const capReached = () =>
  Response.json({ error: "daily_cap" }, { status: 503, headers: { "Cache-Control": "no-store" } });
