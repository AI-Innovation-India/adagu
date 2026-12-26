/**
 * Server only. Keeps each spoken clip for 10 minutes, so that a phone whose download stalled can
 * ask again and get the same clip, without a second call to Sarvam.
 *
 * Found by a hash of the text, never by a name or a ticket. It is in this process's memory, and in
 * Vercel's Runtime Cache because the second request can reach another process.
 */
import { createHash } from "node:crypto";
import { getCache } from "@vercel/functions";

export const KEEP_CLIP_S = 10 * 60;
const MOST_IN_MEMORY = 30;
/** The Runtime Cache takes items up to 2 MB. A longer clip stays in memory only. */
const MOST_SHARED = 1_900_000;
/** While one process makes a clip, another waits for it. The phone gives up after 15 seconds. */
const MAKING_S = 45;
const WAIT_MS = 13_000;
const LOOK_EVERY_MS = 400;

export interface Clip { audio: Uint8Array<ArrayBuffer>; path: string }
export const clipKey = (text: string, lang: string) => `adagu-voice:${createHash("sha256").update(`${lang}\n${text}`).digest("hex")}`;

const memory = new Map<string, Promise<Clip>>();

async function shared<T>(use: (cache: ReturnType<typeof getCache>) => Promise<T>): Promise<T | undefined> {
  try { return await use(getCache()); } catch { return undefined; } // memory still works
}
async function stored(key: string): Promise<Clip | null> {
  const found = (await shared((c) => c.get(key))) as { audio?: unknown; path?: unknown } | null | undefined;
  return typeof found?.audio === "string" && typeof found.path === "string" ? { audio: new Uint8Array(Buffer.from(found.audio, "base64")), path: found.path } : null;
}

/** The clip for a key, and whether it was already there. `make` runs only if nobody has made it or is making it. */
export async function clipOnce(key: string, make: () => Promise<Clip>): Promise<{ clip: Clip; repeat: boolean }> {
  const known = memory.get(key);
  if (known) return { clip: await known, repeat: true };
  let repeat = true;
  const making = `${key}:making`;
  const mine = (async () => {
    const found = await stored(key);
    if (found) return found;
    if (await shared((c) => c.get(making))) {
      for (const until = Date.now() + WAIT_MS; Date.now() < until; ) {
        await new Promise((done) => setTimeout(done, LOOK_EVERY_MS));
        const clip = await stored(key);
        if (clip) return clip;
      }
      throw new Error("the clip being made did not arrive");
    }
    repeat = false;
    await shared((c) => c.set(making, true, { ttl: MAKING_S }));
    try {
      const clip = await make();
      const audio = Buffer.from(clip.audio).toString("base64");
      if (audio.length <= MOST_SHARED) await shared((c) => c.set(key, { audio, path: clip.path }, { ttl: KEEP_CLIP_S }));
      return clip;
    } finally {
      await shared((c) => c.delete(making));
    }
  })();
  memory.set(key, mine);
  if (memory.size > MOST_IN_MEMORY) memory.delete(memory.keys().next().value!);
  const forget = () => { if (memory.get(key) === mine) memory.delete(key); };
  try {
    const clip = await mine;
    setTimeout(forget, KEEP_CLIP_S * 1000).unref?.();
    return { clip, repeat };
  } catch (error) {
    forget(); // a failure is not kept: pressing again tries again
    throw error;
  }
}

/** For tests: as in a new server process. */
export const forgetClips = () => memory.clear();
