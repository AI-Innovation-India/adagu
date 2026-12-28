/** A voice clip that did not arrive is asked for once more, and never made twice. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { download, VOICE_WAIT_MS } from "../components/play_button";
import { T } from "../lib/app/strings";

const cache = vi.hoisted(() => ({ items: new Map<string, unknown>(), ttl: new Map<string, number>(), broken: false }));
vi.mock("@vercel/functions", () => ({
  getCache: () => {
    if (cache.broken) throw new Error("down");
    return {
      get: async (key: string) => cache.items.get(key) ?? null,
      set: async (key: string, value: unknown, { ttl }: { ttl: number }) => { cache.items.set(key, value); cache.ttl.set(key, ttl); },
      delete: async (key: string) => { cache.items.delete(key); },
    };
  },
}));

const TEXT = "மொத்தம் நூறு ரூபாய்.";
let visitor = 0;
let calls = 0;
let sarvam: () => Promise<Response>;
/** A freshly loaded route, as in a new server process. */
async function aProcess() {
  vi.resetModules();
  const { POST } = await import("../app/api/speak/route");
  return async (body: object = { text: TEXT }) => {
    const r = await POST(new Request("http://localhost/", { method: "POST", body: JSON.stringify(body), headers: { "x-real-ip": `v-${visitor++}` } }));
    return [r.status, r.ok ? await r.text() : ((await r.json()) as { error: string }).error];
  };
}
beforeEach(() => {
  cache.items.clear(); cache.ttl.clear(); cache.broken = false; calls = 0;
  vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.stubEnv("SARVAM_TTS_MODEL", ""); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice"); vi.stubEnv("DAILY_VOICE_CAP", "50");
  for (const l of ["info", "error"] as const) vi.spyOn(console, l).mockImplementation(() => {});
  sarvam = async () => Response.json({ audios: [Buffer.from(`clip ${calls}`).toString("base64")] });
  vi.stubGlobal("fetch", async () => { calls++; return sarvam(); });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("asked again, the same or another process sends the same clip: one Sarvam call, counted once, kept 10 minutes", async () => {
  const first = await aProcess();
  expect(await first()).toEqual([200, "clip 1"]);
  expect(await first()).toEqual([200, "clip 1"]);
  expect(await (await aProcess())()).toEqual([200, "clip 1"]);
  expect(calls).toBe(1);
  const count = [...cache.items].find(([key]) => key.startsWith("adagu-calls:"))!;
  expect(count[1]).toBe(1);
  expect([...cache.ttl].find(([key]) => /^adagu-voice:[0-9a-f]+$/.test(key))![1]).toBe(600);
  expect(await first({ text: "வேறு பதில்." })).toEqual([200, "clip 2"]);
});

test("asked again while the clip is still being made, both get it from one call", async () => {
  let finish = () => {};
  sarvam = () => new Promise((done) => { finish = () => done(Response.json({ audios: [Buffer.from("slow").toString("base64")] })); });
  const [one, two] = [await aProcess(), await aProcess()];
  const a = one();
  await vi.waitFor(() => expect(calls).toBe(1));
  const [b, c] = [one(), two()];
  await new Promise((r) => setTimeout(r, 50));
  finish();
  expect(await Promise.all([a, b, c])).toEqual([[200, "slow"], [200, "slow"], [200, "slow"]]);
  expect(calls).toBe(1);
});

test("without the shared cache, one process still makes it once; after 10 minutes it is gone", async () => {
  cache.broken = true;
  vi.useFakeTimers();
  const say = await aProcess();
  await say(); await say();
  expect(calls).toBe(1);
  await vi.advanceTimersByTimeAsync(600_000);
  await say();
  expect(calls).toBe(2);
});

test("a failure is not kept, and a kept clip is sent even when the day's cap is used up", async () => {
  const good = sarvam;
  sarvam = async () => Response.json({}, { status: 500 });
  const say = await aProcess();
  expect(await say()).toEqual([502, "speech_failed"]);
  sarvam = good;
  expect(await say()).toEqual([200, "clip 2"]);
  vi.stubEnv("DAILY_VOICE_CAP", "0");
  expect(await say()).toEqual([200, "clip 2"]);
  expect(await say({ text: "புதிய பதில்." })).toEqual([503, "daily_cap"]);
});

/** The phone. Each reply is for one try; reports to our server are collected. */
function phone(...replies: (() => Promise<Response>)[]) {
  vi.useFakeTimers();
  const limits: number[] = [], reports: Record<string, unknown>[] = [];
  let tries = 0;
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => { limits.push(ms); return new AbortController().signal; });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/voice_load") { reports.push(JSON.parse(String(init.body))); return new Response(null, { status: 204 }); }
    return replies[tries++]!();
  });
  return { limits, reports, tries: () => tries };
}
const late = async (): Promise<Response> => { throw new DOMException("late", "TimeoutError"); };
const stalled = async () => ({ ok: true, status: 200, blob: late }) as unknown as Response;
const good = async () => new Response("sound");

test("a stall in the middle of the download is tried once more, after 15 seconds", async () => {
  const p = phone(stalled, good);
  const got = download("a1b2c3", "/api/speak");
  await vi.advanceTimersByTimeAsync(1_000);
  expect(await (await got).blob!.text()).toBe("sound");
  expect(VOICE_WAIT_MS).toBe(15_000);
  expect(p.limits.filter((ms) => ms === 15_000)).toHaveLength(2);
  expect(p.reports).toMatchObject([{ trace: "a1b2c3", outcome: "timed_out", attempt: 1 }, { trace: "a1b2c3", outcome: "loaded", attempt: 2 }]);
});

test("two failures stop there, with the message in both languages", async () => {
  const p = phone(stalled, async () => { throw new TypeError("Failed to fetch"); }, good);
  const got = expect(download("a1b2c3", "/api/speak")).rejects.toMatchObject({ shown: T.voiceNotLoaded, code: "voice_failed" });
  await vi.advanceTimersByTimeAsync(5_000);
  await got;
  expect(p.tries()).toBe(2);
  expect(p.reports.map((r) => r.outcome)).toEqual(["timed_out", "no_connection"]);
  expect(T.voiceNotLoaded.en).toBe("The voice didn't load on this connection. The text above is the same answer.");
});

test("an answer that is an error is not asked for again", async () => {
  const p = phone(async () => Response.json({ error: "speech_failed" }, { status: 502 }), good);
  expect((await download("a1b2c3", "/api/speak")).blob).toBeNull();
  expect([p.tries(), p.reports[0]!.outcome]).toEqual([1, "refused"]);
});
