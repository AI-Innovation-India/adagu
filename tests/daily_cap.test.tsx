/** The day's cap on live Sarvam calls, for everyone together. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LangProvider } from "../components/lang";
import { Reading } from "../components/reading";
import { randomId, readPhotos } from "../lib/app/photo";

/** Vercel's Runtime Cache: one for all processes. */
const cache = vi.hoisted(() => ({ items: new Map<string, unknown>(), ttl: new Map<string, number>(), broken: false }));
vi.mock("@vercel/functions", () => ({
  getCache: () => ({
    get: async (key: string) => { if (cache.broken) throw new Error("down"); return cache.items.get(key) ?? null; },
    set: async (key: string, value: unknown, { ttl }: { ttl: number }) => { if (cache.broken) throw new Error("down"); cache.items.set(key, value); cache.ttl.set(key, ttl); },
    delete: async (key: string) => { if (cache.broken) throw new Error("down"); cache.items.delete(key); },
  }),
}));

const FACTS = { case: "letter_top", facts: { INTEREST: "₹204.50", TOTAL: "₹40,204.50" } };
let paid: string[];
let logged: string[];
let visitors = 0;
const headers = () => ({ "x-real-ip": `cap-${visitors++}` });
/** Freshly loaded routes, as in a new server process. */
async function aProcess() {
  vi.resetModules();
  const [explain, fault, vision, speak, poll, token] = [await import("../app/api/explain/route"), await import("../app/api/fault/route"), await import("../app/api/vision/route"), await import("../app/api/speak/route"), await import("../app/api/vision/[id]/route"), await import("../lib/app/job_token")];
  return {
    read(id = randomId()) {
      const form = new FormData();
      form.append("kind", "pawn_ticket"); form.append("request_id", id); form.append("page", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1])]), "p.jpg");
      return vision.POST(new Request("http://localhost/", { method: "POST", body: form, headers: headers() }));
    },
    speak: (text = "வணக்கம்.") => speak.POST(new Request("http://localhost/", { method: "POST", body: JSON.stringify({ text }), headers: headers() })),
    explain: () => explain.POST(new Request("http://localhost/", { method: "POST", body: JSON.stringify(FACTS), headers: headers() })),
    fault: (body = '{"trace":"a1b2c3","step":"rules","error":"result_error","version":"dev"}', who = headers()) => fault.POST(new Request("http://localhost/", { method: "POST", body, headers: who })),
    faults: async () => (await (await fault.GET(new Request("http://localhost/", { headers: headers() }))).json()).result_faults as Record<string, unknown>,
    poll: () => { const id = token.jobToken("pawn_ticket", "j"); return poll.GET(new Request("http://localhost/", { headers: headers() }), { params: Promise.resolve({ id }) }); },
  };
}
const statuses = async (n: number, call: () => Promise<Response>) => { const all: number[] = []; for (let i = 0; i < n; i++) all.push((await call()).status); return all; };

beforeEach(() => {
  cache.items.clear(); cache.ttl.clear(); cache.broken = false; paid = []; logged = [];
  vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.stubEnv("SARVAM_TTS_MODEL", ""); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice"); vi.stubEnv("DAILY_VISION_CAP", "3"); vi.stubEnv("DAILY_VOICE_CAP", "2");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T10:00:00Z") });
  for (const l of ["info", "log", "warn", "error"] as const) vi.spyOn(console, l).mockImplementation((...a) => void logged.push(a.join(" ")));
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/status")) return Response.json({ status: "running" });
    paid.push(url.split("/").at(-1)!);
    return Response.json(url.endsWith("/extract") ? { job_id: "j" } : { audios: ["AAAA"] });
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("the count is shared by every process, and vision and voice are counted apart", async () => {
  for (let i = 0; i < 3; i++) expect((await (await aProcess()).read()).status).toBe(202);
  const last = await aProcess();
  const refused = await last.read();
  expect([refused.status, await refused.json()]).toEqual([503, { error: "daily_cap" }]);
  expect(paid).toHaveLength(3);
  let say = 0;
  expect(await statuses(3, () => last.speak(["ஒன்று.", "இரண்டு.", "மூன்று."][say++]))).toEqual([200, 200, 503]);
  expect(paid).toHaveLength(5);
  expect((await last.poll()).status).toBe(200); // readings already started can finish
});

test("the same upload sent again is not counted again, even once the cap is reached", async () => {
  const id = randomId();
  for (let i = 0; i < 3; i++) expect((await (await aProcess()).read(id)).status).toBe(202);
  expect([...cache.items].find(([key]) => key.endsWith(":vision"))![1]).toBe(1);
  const p = await aProcess();
  expect(await statuses(3, () => p.read())).toEqual([202, 202, 503]);
  expect((await p.read(id)).status).toBe(202);
});

test("a new day in India starts at zero", async () => {
  vi.setSystemTime(new Date("2026-12-25T18:29:00Z")); // 11:59 PM
  const p = await aProcess();
  expect(await statuses(4, () => p.read())).toEqual([202, 202, 202, 503]);
  vi.setSystemTime(new Date("2026-12-25T18:31:00Z")); // 12:01 AM
  expect((await p.read()).status).toBe(202);
});

test("calls at the same moment in one process are all counted", async () => {
  const p = await aProcess();
  const all = await Promise.all(Array.from({ length: 8 }, () => p.read()));
  expect(all.filter((r) => r.status === 202)).toHaveLength(3);
});

test("a lost entry, or no cache at all, falls back to what the process has seen", async () => {
  const p = await aProcess();
  await statuses(2, () => p.read());
  cache.items.clear();
  expect(await statuses(2, () => p.read())).toEqual([202, 503]);
  cache.broken = true;
  const q = await aProcess();
  expect(await statuses(4, () => q.read())).toEqual([202, 202, 202, 503]);
});

test("chat has its own cap, and each try is counted", async () => {
  vi.stubEnv("DAILY_CHAT_CAP", "3");
  expect((await (await aProcess()).explain()).status).toBe(200); // two rejected tries
  const p = await aProcess();
  const second = await p.explain(); // room for one more try, then the template
  expect([second.status, (await second.json()).source]).toEqual([200, "template"]);
  const third = await p.explain();
  expect([third.status, await third.json()]).toEqual([503, { error: "daily_cap" }]);
  expect(paid).toEqual(["completions", "completions", "completions"]);
  expect((await p.speak()).status).toBe(200);
});

test("result faults are counted by day, across processes, and only the fixed names are accepted", async () => {
  await (await aProcess()).fault();
  const p = await aProcess();
  for (const bad of ["", "principal 40000", "null", "[]", "{}", '"result_error"', '["result_error"]', '{"event":"result_error"}', '{"trace":"a1b2c3","step":"rules","error":"toString","version":"dev"}', '{"trace":"a1b2c3","step":"rules","error":["result_error"],"version":"dev"}', '{"trace":"a1b2c3","step":"கடன்","error":"result_error","version":"dev"}', '{"trace":"40000","step":"rules","error":"result_error","version":"dev"}', '{"trace":"a1b2c3","step":"rules","error":"result_error","version":"Secret"}', '{"trace":"a1b2c3","step":"rules","error":"result_error","version":"dev","total":"1"}', `{"trace":"a1b2c3","step":"rules","error":"result_error","version":"dev"}${" ".repeat(150)}`])
    expect((await p.fault(bad)).status, bad).toBe(400);
  expect((await p.fault('{"trace":"a1b2c3","step":"rules","error":"result_missing","version":"dev"}')).status).toBe(204);
  vi.stubEnv("DEMO_ONLY", "true"); // costs nothing, so it still counts
  await p.fault();
  vi.setSystemTime(new Date("2026-12-26T10:00:00Z"));
  await p.fault();
  const counts = await (await aProcess()).faults();
  expect(Object.keys(counts)).toHaveLength(7);
  expect(counts).toMatchObject({ "2026-12-26": { result_error: 1 }, "2026-12-25": { result_error: 2, result_missing: 1 }, "2026-12-24": {} });
  expect(logged.filter((l) => !l.startsWith("{"))).toEqual(["result_error today: 1", "result_missing today: 1", "result_error today: 2", "result_error today: 1"]);
  expect([...cache.items]).toEqual([["adagu-faults:2026-12-25:result_error", 2], ["adagu-faults:2026-12-25:result_missing", 1], ["adagu-faults:2026-12-26:result_error", 1]]);
  expect(paid).toEqual([]);
  const one = { "x-real-ip": "one-visitor" };
  expect(await statuses(21, () => p.fault(undefined, one))).toEqual([...Array(20).fill(204), 429]);
  vi.setSystemTime(new Date("2026-12-26T10:59:00Z"));
  expect((await p.fault(undefined, one)).status).toBe(429);
  vi.setSystemTime(new Date("2026-12-26T11:00:01Z"));
  expect((await p.fault(undefined, one)).status).toBe(204);
});

test("60, 200 and 100 unless a whole number is set; 0 allows none", async () => {
  const { capFor } = await import("../lib/app/daily_cap");
  for (const bad of ["", " ", "many", "-1", "2.5"]) {
    vi.stubEnv("DAILY_VISION_CAP", bad); vi.stubEnv("DAILY_VOICE_CAP", bad); vi.stubEnv("DAILY_CHAT_CAP", bad);
    expect([capFor("vision"), capFor("voice"), capFor("chat")]).toEqual([60, 200, 100]);
  }
  vi.stubEnv("DAILY_VISION_CAP", "0");
  expect((await (await aProcess()).read()).status).toBe(503);
  expect(paid).toEqual([]);
});

test("a preview voice counts every call it can make", async () => {
  vi.stubEnv("SARVAM_TTS_MODEL", "made-up"); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice"); vi.stubEnv("DAILY_VOICE_CAP", "3");
  const p = await aProcess();
  let say = 0;
  expect(await statuses(2, () => p.speak(["ஒன்று.", "இரண்டு."][say++]))).toEqual([200, 503]); // 2 each
});

test("bad requests are not counted, and the log has only counts besides the trace lines", async () => {
  const p = await aProcess();
  expect((await p.speak("₹45")).status).toBe(400);
  await p.speak();
  await statuses(4, () => p.read());
  expect(logged.filter((l) => !l.startsWith("{"))).toEqual(["daily voice: 1/2", "daily vision: 1/3", "daily vision: 2/3", "daily vision: 3/3", "daily vision: 3/3, refused"]);
  const clips = [...cache.items].filter(([key]) => key.startsWith("adagu-voice:"));
  expect(clips).toEqual([[expect.stringMatching(/^adagu-voice:[0-9a-f]{64}$/), { audio: "AAAA", path: "public" }]]); // no text
  expect([...cache.items].filter(([key]) => !key.startsWith("adagu-voice:")).every(([, v]) => typeof v === "number" || v === true)).toBe(true);
});

test("the phone says so in Tamil and English and offers the samples, not another try", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "daily_cap" }, { status: 503 }));
  await expect(readPhotos("pawn_ticket", [new Blob(["x"])])).rejects.toMatchObject({ problem: "daily_cap" });
  const html = renderToStaticMarkup(<LangProvider><Reading reader={{ problem: "daily_cap", progress: { step: "uploading", retrying: false }, again: () => {} }} /></LangProvider>);
  for (const text of ["நாளை மீண்டும் வாருங்கள்", "come back tomorrow", 'href="/demo"']) expect(html).toContain(text);
  expect(html).not.toContain("மீண்டும் முயற்சி செய்</button>");
});
