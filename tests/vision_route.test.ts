import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/vision/route";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let visitors = 0; // each request from someone new, so the rate limit stays out of the way
function post(kind: string | null, ...files: Uint8Array<ArrayBuffer>[]) {
  const form = new FormData();
  if (kind) form.append("kind", kind);
  for (const f of files) form.append("page", new Blob([f]), "a persons name.jpg");
  return POST(new Request("http://localhost/api/vision", { method: "POST", body: form, headers: { "x-real-ip": `test-${visitors++}` } }));
}
let logged: unknown[][];
beforeEach(() => {
  logged = [];
  vi.stubEnv("SARVAM_API_KEY", "test-key");
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
  for (const level of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, level).mockImplementation((...a) => void logged.push(a));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

test("returns the fields and logs nothing", async () => {
  const replies = [json({ job_id: "j" }), json({ status: "completed" }), json({ result: { shop: { value: "Secret Shop", source_text: "Secret Shop" } } })];
  const bodies: unknown[] = [];
  vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => { bodies.push(init?.body); return replies.shift()!; });
  const response = await post("pawn_ticket", JPEG, JPEG);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await response.json()).document.shop.value).toBe("Secret Shop");
  expect((bodies[0] as FormData).getAll("file").map((f) => (f as File).name)).toEqual(["page1.jpg", "page2.jpg"]);
  expect(logged).toEqual([]);
});

test("a failed Extract is an error: no fallback, no data, nothing private in the reply or the log", async () => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => { urls.push(url); return json({ error: { code: "BAD_FILE", message: "Secret Shop" } }, 422); });
  const response = await post("pawn_ticket", JPEG);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "read_failed" });
  expect(urls).toEqual(["https://api.sarvam.ai/doc-ai/v1/job/extract"]);
  expect(logged).toEqual([["vision:", "Sarvam extract failed (422, BAD_FILE)"]]);
});

test("bad requests never reach Sarvam", async () => {
  const fetched = vi.fn();
  vi.stubGlobal("fetch", fetched);
  const status = async (r: Promise<Response>) => (await r).status;
  expect(await status(post(null, JPEG))).toBe(400);
  expect(await status(post("passport", JPEG))).toBe(400);
  expect(await status(post("pawn_ticket"))).toBe(400);
  expect(await status(post("gold_loan_letter", JPEG, JPEG))).toBe(400);
  expect(await status(post("pawn_ticket", new Uint8Array([1, 2, 3, 4])))).toBe(415);
  expect(await status(post("pawn_ticket", new Uint8Array(4_000_001)))).toBe(413);
  expect(fetched).not.toHaveBeenCalled();
});
