/** Tracing: every request can be found by its ID, and no log line can hold anything from a document, a question or a visitor. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as askRoute } from "../app/api/ask/route";
import { POST as fault } from "../app/api/fault/route";
import { POST as listen } from "../app/api/listen/route";
import { POST as speak } from "../app/api/speak/route";
import { POST as vision } from "../app/api/vision/route";
import { POST as voiceLoad } from "../app/api/voice_load/route";
import { GET as poll } from "../app/api/vision/[id]/route";
import { LangProvider } from "../components/lang";
import { Reading } from "../components/reading";
import { askBody } from "../lib/app/ask_body";
import { demoTickets } from "../lib/app/demo";
import { DEMO_DATE } from "../lib/app/demo_date";
import { confirmDraft } from "../lib/app/draft";
import { TRACE } from "../lib/app/fault";
import { jobToken } from "../lib/app/job_token";
import { randomId } from "../lib/app/photo";
import { resultFor, type Result } from "../lib/app/result";
import { laterQuestion } from "../lib/app/later_question";
import { recentSteps, recordStep, reportFault, tracedFetch } from "../lib/app/trace";
import { logStep, withTrace } from "../lib/app/trace_log";
import { forgetClips } from "../lib/app/voice_clips";
import { answerFrom } from "../lib/rules/answer";
import { cardSpeech, resultSummary } from "../lib/rules/explanation";

vi.mock("@vercel/functions", () => ({ getCache: () => { throw new Error("off Vercel"); } }));

const KEY = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { documents: { id: string; fields: unknown; expected?: unknown }[] };
const READINGS = JSON.parse(readFileSync("data/samples/demo/readings.json", "utf8")) as { documents: Record<string, unknown> };
const IP = "203.0.113.77";
const QUESTION = "மொத்தம் எவ்வளவு கட்டணும்?";
const ID = "a1b2c3";
/** Everything a line may say. A figure can only be a time or an HTTP status. */
const LINE = /^\{"trace":"[0-9a-f]{6}","route":"[a-z_]+","step":"[a-z]+","ms":\d+,"sarvam":(?:null|\d{3}),"error":(?:null|"[a-z_]+"),"cause":(?:null|"[a-z_]+"),"fallback":(?:true|false),"cap":(?:true|false),"rate_limit":(?:true|false),"repeat":(?:true|false),(?:"outcome":"[a-z_]+","attempt":[12],)?"version":"(?:dev|[0-9a-f]{7})"\}$/;
const COUNT = /^(daily (vision|voice|chat|listen): \d+\/\d+(, refused)?|[a-z_]+ today: \d+)$/;

/** Every value in the answer key, as written and, for amounts, as shown. */
function values(from: unknown): string[] {
  if (Array.isArray(from)) return from.flatMap(values);
  if (typeof from === "object" && from !== null) return Object.values(from).flatMap(values);
  if (typeof from === "number") return [String(from), from.toLocaleString("en-IN")];
  return typeof from === "string" ? [from] : [];
}
const SECRETS = [...new Set(KEY.documents.flatMap((d) => values([d.fields, d.expected])))].filter((v) => v.length > 1);
/** What leaks in a line: any field of the answer key, Tamil, an address or a rupee sign. Times and statuses are taken out first: LINE has already limited them. */
function leaks(line: string): string[] {
  const said = line.replace(/"(ms|sarvam)":\d+/g, "").replace(/"(trace|version)":"[0-9a-f]+"/g, "").replace(COUNT, "");
  const words = said.toLowerCase().split(/[^\p{L}\p{M}\p{N}.,/-]+/u);
  return [
    ...SECRETS.filter((v) => (/^[\p{L}\p{N}.,/-]+$/u.test(v) ? words.includes(v.toLowerCase()) : said.toLowerCase().includes(v.toLowerCase()))),
    ...(said.match(/\p{Script=Tamil}+|₹|203\.0\.113/gu) ?? []),
  ];
}

let logged: string[];
let visitor = 0;
const headers = (ip = `${IP}${visitor++}`) => ({ "x-trace": ID, "x-vercel-forwarded-for": ip });
const post = (body: BodyInit, ip?: string) => new Request("http://localhost/", { method: "POST", body, headers: headers(ip) });
const lines = () => logged.filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
beforeEach(() => {
  logged = []; forgetClips();
  vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.stubEnv("SARVAM_TTS_MODEL", ""); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice");
  for (const cap of ["VISION", "VOICE", "CHAT", "LISTEN"]) vi.stubEnv(`DAILY_${cap}_CAP`, "1000");
  for (const l of ["info", "log", "warn", "error", "debug"] as const) vi.spyOn(console, l).mockImplementation((...a) => { const line = a.map(String).join(" "); if (!line.startsWith("Runtime Cache unavailable")) logged.push(line); }); // that is the library, off Vercel
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 1]);
const WAV = new TextEncoder().encode("RIFF0000WAVEfmt ");
const chat = (content: string) => Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });

test.each(KEY.documents.map((d) => d.id))("%s: nothing from the ticket, the question or the visitor gets into a log line, when all goes well or badly", async (id) => {
  const document = KEY.documents.find((d) => d.id === id)!;
  const ticket = demoTickets()[KEY.documents.indexOf(document)]!;
  const checked = confirmDraft(ticket.draft, DEMO_DATE);
  const worked = checked.ok && resultFor(checked.facts, DEMO_DATE);
  if (!worked || !worked.ok) throw new Error("the sample should work");
  const result: Result = worked.result;
  const kind = result.kind;
  const all = JSON.stringify([document.fields, READINGS.documents[id]]);
  const run = async () => {
    forgetClips();
    const form = new FormData();
    form.append("kind", kind); form.append("request_id", randomId()); form.append("page", new Blob([JPEG]), `${all.slice(0, 40)}.jpg`);
    await vision(post(form));
    await poll(new Request("http://localhost/", { headers: headers() }), { params: Promise.resolve({ id: jobToken(kind, "job1") }) });
    await listen(post(WAV));
    await askRoute(post(JSON.stringify(askBody(QUESTION, result))));
    await askRoute(post(all.slice(0, 5000)));
    await speak(post(JSON.stringify({ text: "மொத்தம் கட்ட வேண்டியது நூறு ரூபாய்." })));
    await speak(post(JSON.stringify({ text: all.slice(0, 1000) })));
    await fault(post(all.slice(0, 100)));
    await voiceLoad(post(all.slice(0, 100)));
    await voiceLoad(post(JSON.stringify({ trace: ID, ms: 900, outcome: all.slice(0, 20), attempt: 1, version: "dev" })));
    await voiceLoad(post(JSON.stringify({ trace: ID, ms: 15_002, outcome: "timed_out", attempt: 1, version: "dev" })));
    await fault(post(JSON.stringify({ trace: ID, step: "extract", error: "read_failed", version: "abc1234" })));
  };
  const good = async (url: string) => {
    if (url.endsWith("/extract")) return Response.json({ job_id: "job1" });
    if (url.endsWith("/status")) return Response.json({ status: "completed", note: all });
    if (url.endsWith("/results")) return Response.json({ result: (READINGS.documents[id] as { document?: unknown }).document ?? READINGS.documents[id] });
    if (url.endsWith("/speech-to-text")) return Response.json({ transcript: QUESTION });
    if (url.endsWith("/text-to-speech")) return Response.json({ audios: ["AAAA"] });
    return chat(all); // valid JSON of the wrong shape, full of the ticket
  };
  const replies: ((url: string) => Promise<Response>)[] = [
    good,
    async () => Response.json({ error: { code: "Kalaiselvi_45000", message: all } }, { status: 422, statusText: "Ponnagaram" }),
    async () => new Response(all, { status: 200 }),
    async () => { throw new TypeError(all); },
    async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => { throw new Error(all); } }) as unknown as Response,
  ];
  for (const reply of replies) { vi.stubGlobal("fetch", reply); await run(); }
  expect(lines().length).toBeGreaterThan(40);
  for (const line of logged) {
    expect(line).toMatch(line.startsWith("{") ? LINE : COUNT);
    expect(leaks(line), line).toEqual([]);
  }
});

test("no answer, figure, name or question reaches a log line, typed or spoken", async () => {
  const facts = { kind: "pawn_ticket" as const, name: "PUNJAB & SIND BANK", number: "GL-4821", principalPaise: 4_000_000, startDate: "2026-06-01", rate: "18", unit: "per_annum" as const, convention: "month_part_full" as const, agreedMonths: null, receivedPaise: null, extraChargesPaise: 0, hasTamil: null, hasEnglish: null };
  let checked = 0;
  for (const company of [{}, { company: true as const }]) {
    const worked = resultFor({ ...facts, ...company }, "2026-12-28");
    if (!worked.ok) throw new Error("the sample should work");
    const { result } = worked;
    const later = laterQuestion("மூணு மாசம் கழிச்சு கட்டினா எவ்வளவு?", result)!;
    const spoken = [later.spoken, resultSummary(result, "spoken")!, cardSpeech(result)!];
    const choice = { question_in_english: "How much is the total?", about_a_different_ticket: false, about: "this_loan", fact_1: "TOTAL", fact_2: "NONE", law_1: "NONE", law_2: "NONE", sentence_1: "மொத்தம் {TOTAL} கட்டுங்கள்.", sentence_2: "" };
    vi.stubGlobal("fetch", async (url: string) => (url.endsWith("/speech-to-text") ? Response.json({ transcript: QUESTION }) : url.endsWith("/text-to-speech") ? Response.json({ audios: ["AAAA"] }) : chat(JSON.stringify(choice))));
    const replies = [await askRoute(post(JSON.stringify(askBody(QUESTION, result)))), await listen(post(WAV))];
    for (const text of spoken) replies.push(await speak(post(JSON.stringify({ text }))));
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]); // answers were really made
    const reply = (await replies[0]!.json()) as { answer: Parameters<typeof answerFrom>[1] };
    const said = [later, answerFrom(result, reply.answer)].flatMap((a) => [a.shown, a.spoken]).concat(spoken, resultSummary(result, "shown")!, QUESTION, facts.name, facts.number);
    const words = [...new Set(said.flatMap((text) => text.split(/[\s.,;]+/)).filter((w) => /[\p{L}\p{M}₹]/u.test(w) && w.length > 2))];
    const figures = ["40000", "40,000", "4000000", "4200", "4,200", "420000", "44200", "44,200", "4420000", "46000", "46,000", "18%", "2026-06-01", "2027-03-28", "2027-06-08"];
    expect(logged.length).toBeGreaterThan(5);
    for (const line of logged) {
      expect(line).toMatch(line.startsWith("{") ? LINE : COUNT);
      expect([...words, ...figures].filter((w) => line.replace(/"(?:ms)":\d+/g, "").includes(w)), line).toEqual([]);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(10);
});

test("the check above does find a leak", () => {
  for (const bad of ['{"error":"45000"}', '{"error":"M. Kalaiselvi"}', '{"error":"VM-2026-0817-031"}', '{"x":"வட்டி"}', `{"ip":"${IP}"}`, '{"x":"45,000"}']) expect(leaks(bad), bad).not.toEqual([]);
});

test("even a careless call cannot log a value", async () => {
  const route = withTrace("ask", async () => {
    logStep("chat", performance.now(), { error: "மொத்தம் ₹45,000", sarvam: "45000" as unknown as number });
    logStep("M. Kalaiselvi" as "chat", performance.now());
    throw new Error("principal 45000, M. Kalaiselvi");
  });
  const response = await route(post("{}"));
  expect([response.status, await response.json(), response.headers.get("x-trace")]).toEqual([500, {}, ID]);
  expect(lines()).toMatchObject([{ step: "chat", error: "other", sarvam: null }, { step: "other" }, { step: "request", error: "unexpected" }]);
  for (const line of logged) expect(leaks(line), line).toEqual([]);
});

test("a request has one ID on every line and in its reply; anything but an ID is replaced", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ transcript: QUESTION }));
  const response = await listen(post(WAV));
  expect(response.headers.get("x-trace")).toBe(ID);
  expect(lines()).toMatchObject([{ trace: ID, route: "listen", step: "stt", sarvam: 200, error: null }, { trace: ID, route: "listen", step: "request", error: null }]);
  for (const sent of ["", "A1B2C3", "a1b2c3d", "M. Kalaiselvi"]) {
    const other = (await listen(new Request("http://localhost/", { method: "POST", body: WAV, headers: { "x-trace": sent, "x-real-ip": `id-${visitor++}` } }))).headers.get("x-trace")!;
    expect(other).toMatch(TRACE);
    expect(other).not.toBe(ID);
  }
});

test("a cap, a rate limit and a fallback voice are marked, and the version is the commit", async () => {
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "c98cc33".padEnd(40, "0"));
  const say = (ip?: string) => speak(post(JSON.stringify({ text: "வணக்கம்." }), ip));
  let calls = 0;
  vi.stubEnv("SARVAM_TTS_MODEL", "made-up"); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice");
  vi.stubGlobal("fetch", async () => (calls++ === 0 ? Response.json({}, { status: 500 }) : Response.json({ audios: ["AAAA"] })));
  await say();
  expect(lines()).toMatchObject([{ step: "tts", sarvam: 500, error: "sarvam_error" }, { step: "tts", sarvam: 200 }, { step: "request", fallback: true, cap: false, rate_limit: false, version: "c98cc33" }]);
  expect(logged.join()).not.toContain("made-up");
  vi.stubEnv("DAILY_VOICE_CAP", "0"); logged = []; forgetClips();
  await say();
  expect(lines()).toMatchObject([{ step: "request", error: "daily_cap", cap: true, rate_limit: false }]);
  logged = [];
  for (let i = 0; i < 11; i++) await say("198.51.100.1");
  expect(lines().at(-1)).toMatchObject({ error: "too_many", cap: false, rate_limit: true });
});

test("a report from the phone becomes one line with the phone's trace ID, step and version", async () => {
  await fault(new Request("http://localhost/", { method: "POST", body: JSON.stringify({ trace: "ffee00", step: "tts", error: "voice_failed", version: "abc1234" }), headers: { "x-real-ip": "report" } }));
  expect(lines()).toMatchObject([{ trace: "ffee00", route: "fault", step: "tts", error: "voice_failed", version: "abc1234" }]);
});

test("a voice download becomes one line with its time, outcome and try", async () => {
  const send = (body: object) => voiceLoad(new Request("http://localhost/", { method: "POST", body: JSON.stringify(body), headers: { "x-real-ip": `load-${visitor++}` } }));
  const report = { trace: "ffee00", ms: 15_003, outcome: "timed_out", attempt: 1, version: "abc1234" };
  expect((await send(report)).status).toBe(204);
  expect((await send({ ...report, ms: 640, outcome: "loaded", attempt: 2 })).status).toBe(204);
  expect(lines()).toMatchObject([
    { trace: "ffee00", route: "voice_load", step: "download", ms: 15_003, error: "timed_out", outcome: "timed_out", attempt: 1, version: "abc1234" },
    { trace: "ffee00", step: "download", ms: 640, error: null, outcome: "loaded", attempt: 2 },
  ]);
  for (const bad of [{ ...report, ms: 45000.5 }, { ...report, ms: 999_999 }, { ...report, attempt: 3 }, { ...report, outcome: "வட்டி" }, { ...report, text: "x" }, {}]) expect((await send(bad)).status).toBe(400);
});

test("the phone keeps the last 10 steps, in memory, and sends the ID with each request", async () => {
  const sent: RequestInit[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => { sent.push(init); return Response.json({}, { status: 502 }); });
  await tracedFetch(ID, "chat", "/api/ask", { method: "POST", body: QUESTION });
  expect(sent[0]!.headers).toEqual({ "x-trace": ID });
  expect(recentSteps().at(-1)).toEqual({ trace: ID, step: "chat", ms: expect.any(Number), status: 502, error: null });
  await reportFault({ trace: ID, step: "mic", error: "mic_failed" });
  expect(recentSteps().at(-1)).toMatchObject({ step: "mic", error: "mic_failed" });
  for (let i = 0; i < 12; i++) recordStep({ trace: ID, step: "rules", ms: i, status: null, error: null });
  expect(recentSteps().map((s) => s.ms)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const file of ["lib/app/trace.ts", "components/trace.tsx"]) expect(readFileSync(file, "utf8")).not.toMatch(/localStorage|sessionStorage|indexedDB|cookie/i);
});

test("a failed reading shows its trace ID", () => {
  const html = renderToStaticMarkup(<LangProvider><Reading reader={{ problem: "read_failed", progress: { step: "reading", retrying: false }, again: () => {}, trace: ID }} /></LangProvider>);
  expect(html).toContain(`trace ${ID}`);
});
