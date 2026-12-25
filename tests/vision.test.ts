import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readDocument, type Page } from "../lib/sarvam/vision";

const page: Page = { filename: "page1.png", type: "image/png", bytes: new Uint8Array([1]) };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fields = { principal: { value: "45,000/-", source_text: "Principal: 45,000/-" } };

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", "test-key");
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

test("extract submits the pages, polls, then reads the result", async () => {
  const calls: [string, RequestInit][] = [];
  const replies = [json({ job_id: "j1" }), json({ status: "running" }), json({ status: "completed" }), json({ result: fields })];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { calls.push([url, init]); return replies.shift()!; });
  const result = await readDocument("pawn_ticket", [page, page], "extract");
  expect(result.document.principal.value).toBe("45,000/-");
  expect(result.document.pawn_date.value).toBeNull();
  expect(result.seconds).toBeGreaterThanOrEqual(2);
  expect(calls.map(([u]) => u.replace("https://api.sarvam.ai/doc-ai/v1/job/", ""))).toEqual(["extract", "j1/status", "j1/status", "j1/results"]);
  expect((calls[0]![1].body as FormData).getAll("file")).toHaveLength(2);
});

test("the fallback never sends the API key to the download link", async () => {
  const seen = new Map<string, RequestInit>();
  const zip = zipSync({ "document.md": strToU8("Principal: 45,000/-") });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    seen.set(url, init);
    if (url.endsWith("/parse")) return json({ job_id: "j2" });
    if (url.endsWith("/status")) return json({ status: "completed" });
    if (url.endsWith("/download-url")) return json({ url: "https://storage.example/out.zip" });
    if (url.startsWith("https://storage.example")) return new Response(new Uint8Array(zip));
    return json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(fields) } }] });
  });
  const result = await readDocument("pawn_ticket", [page], "parse+chat");
  expect(result.document.principal.value).toBe("45,000/-");
  expect(JSON.stringify(seen.get("https://storage.example/out.zip"))).not.toContain("test-key");
});

test("failures are errors, never data, and do not repeat the response text", async () => {
  vi.stubGlobal("fetch", async () => json({ error: { code: "BAD_FILE", message: "private words" } }, 400));
  await expect(readDocument("pawn_ticket", [page])).rejects.toThrow("Sarvam extract failed (400, BAD_FILE)");
  const partial = [json({ job_id: "j" }), json({ status: "partially_completed" })];
  vi.stubGlobal("fetch", async () => partial.shift()!);
  await expect(readDocument("pawn_ticket", [page])).rejects.toThrow("job_partially_completed");
  vi.stubEnv("SARVAM_API_KEY", "");
  await expect(readDocument("pawn_ticket", [page])).rejects.toThrow("SARVAM_API_KEY_not_set");
});
