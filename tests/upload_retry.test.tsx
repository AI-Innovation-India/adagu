/** A stalled upload: one retry by itself, a note on screen, and no second payment. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/vision/route";
import { LangProvider } from "../components/lang";
import { Reading } from "../components/reading";
import { FIRST_WAIT_MS, randomId, readPhotos, SECOND_WAIT_MS } from "../lib/app/photo";
import { KEEP_MS } from "../lib/app/recent_reads";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const empty = { value: null, source_text: null };
const DOC = { shop: { value: "Shop", source_text: "Shop" }, licence_no: empty, ticket_no: empty, pawn_date: empty, principal: empty, rate_number: empty, rate_unit: empty, interest_rule: empty, items: [] };
beforeEach(() => { vi.useFakeTimers(); vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("the phone", () => {
  const photo = () => new Blob(["photo"]);
  /** Each entry is a reply, or null for a request that never gets one. */
  function network(...replies: (Response | null)[]) {
    const sent: RequestInit[] = [];
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      if (url !== "/api/vision") return Promise.reject(new TypeError("the dead connection"));
      sent.push(init);
      const reply = replies.shift();
      return reply ? Promise.resolve(reply) : new Promise((_, fail) => init.signal!.addEventListener("abort", () => fail(new DOMException("", "AbortError"))));
    });
    return { sent, id: (i: number) => (sent[i]!.body as FormData).get("request_id") };
  }

  test("a reply in time is not retried", async () => {
    const { sent } = network(json({ document: DOC }));
    const onRetry = vi.fn();
    expect((await readPhotos("pawn_ticket", [photo()], undefined, onRetry)).fields.shop!.value).toBe("Shop");
    await vi.advanceTimersByTimeAsync(FIRST_WAIT_MS * 2);
    expect([sent.length, onRetry.mock.calls.length]).toEqual([1, 0]);
  });

  test("no reply in 25 s: one retry, same ID, apart from the dead connection", async () => {
    const { sent, id } = network(null, json({ document: DOC }));
    const onRetry = vi.fn();
    const reading = readPhotos("pawn_ticket", [photo()], undefined, onRetry);
    await vi.advanceTimersByTimeAsync(FIRST_WAIT_MS - 1);
    expect(sent.length).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await reading).fields.shop!.value).toBe("Shop");
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(sent[0]!.signal!.aborted).toBe(true);
    expect(sent.map((s) => s.credentials)).toEqual([undefined, "omit"]);
    expect(id(0)).toMatch(/^[0-9a-f]{32}$/);
    expect(id(1)).toBe(id(0));
  });

  test("a second silence is an error, and Try again keeps the ID until there is an answer", async () => {
    const { sent, id } = network(null, null, json({ document: DOC }), json({ document: DOC }), json({ document: DOC }));
    const photos = [photo()];
    const failed = expect(readPhotos("pawn_ticket", photos)).rejects.toMatchObject({ problem: "no_reply" });
    await vi.advanceTimersByTimeAsync(FIRST_WAIT_MS + SECOND_WAIT_MS);
    await failed;
    expect(sent.length).toBe(2);
    await readPhotos("pawn_ticket", photos);
    expect(id(2)).toBe(id(0));
    await readPhotos("pawn_ticket", photos);
    expect(id(3)).not.toBe(id(0));
    await readPhotos("pawn_ticket", [photo()]);
    expect(id(4)).not.toBe(id(3));
  });

  test("Cancel stops it without a retry", async () => {
    const { sent } = network(null);
    const stop = new AbortController();
    const cancelled = expect(readPhotos("pawn_ticket", [photo()], stop.signal)).rejects.toMatchObject({ name: "AbortError" });
    stop.abort();
    await cancelled;
    await vi.advanceTimersByTimeAsync(FIRST_WAIT_MS * 2);
    expect(sent.length).toBe(1);
  });

  test("the note is in Tamil and English, and only while retrying", () => {
    const html = (retrying: boolean) => renderToStaticMarkup(<LangProvider><Reading reader={{ busy: true, retrying, problem: null, start: async () => {}, cancel: () => {}, clear: () => {} }} /></LangProvider>);
    expect(html(true)).toContain("மீண்டும் முயற்சிக்கிறோம்");
    expect(html(true)).toContain("Trying again");
    expect(html(false)).not.toContain("Trying again");
  });
});

describe("the server", () => {
  let visitors = 0;
  function post(id: string | null, kind = "pawn_ticket", last = 1) {
    const form = new FormData();
    form.append("kind", kind);
    if (id) form.append("request_id", id);
    form.append("page", new Blob([new Uint8Array([0xff, 0xd8, 0xff, last])]), "p.jpg");
    return POST(new Request("http://localhost/api/vision", { method: "POST", body: form, headers: { "x-real-ip": `retry-${visitors++}` } }));
  }
  /** Counts the jobs paid for. */
  function sarvam(status = "completed") {
    const jobs = { paid: 0, status };
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/extract")) { jobs.paid++; return json({ job_id: "j" }); }
      return json(url.endsWith("/status") ? { status: jobs.status } : { result: { shop: DOC.shop } });
    });
    return jobs;
  }
  const settle = async (r: Promise<Response>) => { await vi.advanceTimersByTimeAsync(5_000); return r; };

  test("a retry during the reading shares it: one payment, the same answer", async () => {
    const jobs = sarvam("running");
    const id = randomId();
    const a = post(id);
    await vi.advanceTimersByTimeAsync(25_000);
    const b = post(id);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(jobs.paid).toBe(1);
    jobs.status = "completed";
    const [ra, rb] = [await settle(a), await settle(b)];
    expect([ra.headers.get("x-reading"), rb.headers.get("x-reading")]).toEqual(["new", "shared"]);
    expect(await ra.json()).toEqual(await rb.json());
  });

  test("a finished reading is kept for 10 minutes, then dropped", async () => {
    const jobs = sarvam();
    const id = randomId();
    await settle(post(id));
    await vi.advanceTimersByTimeAsync(KEEP_MS - 20_000);
    expect((await settle(post(id))).headers.get("x-reading")).toBe("shared");
    expect(jobs.paid).toBe(1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect((await settle(post(id))).headers.get("x-reading")).toBe("new");
    expect(jobs.paid).toBe(2);
  });

  test("another ID, type or photo never gets it, nor does a request without a proper ID", async () => {
    const jobs = sarvam();
    const id = randomId();
    for (const r of [post(id), post(randomId()), post(id, "gold_loan_letter"), post(id, "pawn_ticket", 2), post(null), post(null), post("x"), post("x")]) {
      expect((await settle(r)).headers.get("x-reading")).toBe("new");
    }
    expect(jobs.paid).toBe(8);
  });

  test("a failed reading is not kept", async () => {
    const jobs = sarvam("failed");
    const id = randomId();
    expect((await settle(post(id))).status).toBe(502);
    jobs.status = "completed";
    const again = await settle(post(id));
    expect([again.status, again.headers.get("x-reading"), jobs.paid]).toEqual([200, "new", 2]);
  });
});
