import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/vision/route";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let visitors = 0; // each request from someone new, so the rate limit stays out of the way
function send(id: string | null, kind: string | null, ...files: Uint8Array<ArrayBuffer>[]) {
  const form = new FormData();
  if (kind) form.append("kind", kind);
  if (id) form.append("request_id", id);
  for (const f of files) form.append("page", new Blob([f]), "a persons name.jpg");
  return POST(new Request("http://localhost/api/vision", { method: "POST", body: form, headers: { "x-real-ip": `test-${visitors++}` } }));
}
const post = (kind: string | null, ...files: Uint8Array<ArrayBuffer>[]) => send("0123456789abcdef".repeat(2), kind, ...files);
let logged: unknown[][];
beforeEach(() => {
  logged = [];
  vi.stubEnv("SARVAM_API_KEY", "test-key");
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
  for (const level of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, level).mockImplementation((...a) => { if (!String(a[0]).startsWith("Runtime Cache unavailable")) logged.push(a); }); // that is the library, off Vercel
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

test("replies with a job ID as soon as Sarvam has the pages, and logs only the day's count and trace lines", async () => {
  const calls: [string, RequestInit][] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { calls.push([url, init]); return json({ job_id: "j" }, 201); });
  const response = await post("pawn_ticket", JPEG, JPEG);
  expect(response.status).toBe(202);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(Object.keys(await response.json())).toEqual(["id"]);
  expect(calls).toHaveLength(1); // it does not wait for the reading
  expect((calls[0]![1].body as FormData).getAll("file").map((f) => (f as File).name)).toEqual(["page1.jpg", "page2.jpg"]);
  expect(logged.map((l) => l.join(" ")).filter((l) => !l.startsWith("{"))).toEqual([expect.stringMatching(/^daily vision: \d+\/60$/)]);
});

test("a failed Extract is an error: no fallback, no data, nothing private in the reply or the log", async () => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => { urls.push(url); return json({ error: { code: "BAD_FILE", message: "Secret Shop" } }, 422); });
  const response = await post("pawn_ticket", JPEG);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "read_failed" });
  expect(urls).toEqual(["https://api.sarvam.ai/doc-ai/v1/job/extract"]);
  const lines = logged.map(([first]) => String(first)).filter((l) => !l.startsWith("daily vision: ")).map((l) => JSON.parse(l));
  expect(lines).toMatchObject([{ route: "vision", step: "upload", sarvam: 422, error: "sarvam_error" }, { route: "vision", step: "request", sarvam: 422, error: "read_failed", cause: "sarvam_error" }]);
  expect(JSON.stringify(logged)).not.toMatch(/BAD_FILE|Secret|persons/);
});

test("bad requests never reach Sarvam", async () => {
  const fetched = vi.fn();
  vi.stubGlobal("fetch", fetched);
  const status = async (r: Promise<Response>) => (await r).status;
  expect(await status(post(null, JPEG))).toBe(400);
  expect(await status(post("passport", JPEG))).toBe(400);
  for (const id of [null, "", "short", "Z".repeat(32)]) expect(await status(send(id, "pawn_ticket", JPEG))).toBe(400);
  expect(await status(post("pawn_ticket"))).toBe(400);
  expect(await status(post("gold_loan_letter", JPEG, JPEG))).toBe(400);
  expect(await status(post("pawn_ticket", new Uint8Array([1, 2, 3, 4])))).toBe(415);
  expect(await status(post("pawn_ticket", new Uint8Array(4_000_001)))).toBe(413);
  expect(fetched).not.toHaveBeenCalled();
});
