/** The scan as a job: short requests, polling, retries that never start a second job, and what the screen says. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LangProvider } from "../components/lang";
import { Reading } from "../components/reading";
import { jobToken, readToken, submissionKey, TOKEN_MS } from "../lib/app/job_token";
import { POLL_MISSES, POLL_MS, POLL_WAIT_MS, READ_LIMIT_MS, randomId, readPhotos, UPLOAD_WAITS_MS, type Progress, type ReadProblem } from "../lib/app/photo";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const empty = { value: null, source_text: null };
const DOC = { shop: { value: "Shop", source_text: "Shop" }, licence_no: empty, ticket_no: empty, pawn_date: empty, principal: empty, rate_number: empty, rate_unit: empty, interest_rule: empty, items: [] };
beforeEach(() => { vi.useFakeTimers(); vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetModules(); });

describe("the phone", () => {
  const photo = () => new Blob(["photo"]);
  const accepted = () => json({ id: "job1" }, 202);
  const reading = () => json({ state: "reading" });
  const almost = () => json({ state: "almost" });
  const done = () => json({ state: "done", document: DOC });
  /** Each entry is a reply, null for a request that never gets one, or "offline". */
  function network(...replies: (Response | null | "offline")[]) {
    const sent: { url: string; init: RequestInit }[] = [];
    const reports: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      if (url === "/") return Promise.reject(new TypeError("the dead connection"));
      if (url === "/api/fault") { reports.push(JSON.parse(String(init.body))); return Promise.resolve(new Response(null, { status: 204 })); }
      sent.push({ url, init });
      const reply = replies.shift();
      if (reply === "offline") return Promise.reject(new TypeError("Failed to fetch"));
      return reply ? Promise.resolve(reply) : new Promise((_, fail) => init.signal!.addEventListener("abort", () => fail(new DOMException("", "AbortError"))));
    });
    return { sent, reports, id: (i: number) => (sent[i]!.init.body as FormData).get("request_id") };
  }
  function start(photos = [photo()], signal?: AbortSignal) {
    const steps: string[] = [];
    const onProgress = ({ step, retrying }: Progress) => { const s = step + (retrying ? " retrying" : ""); if (steps.at(-1) !== s) steps.push(s); };
    const result = readPhotos("pawn_ticket", photos, signal, onProgress).then((d) => d.fields.shop!.value, (e) => (e.problem ?? e.name) as string);
    return { steps, result };
  }

  test("uploads once, then asks every 2 s, and names each step", async () => {
    const { sent, reports } = network(accepted(), reading(), almost(), done());
    const { steps, result } = start();
    await vi.advanceTimersByTimeAsync(POLL_MS * 3);
    expect(await result).toBe("Shop");
    expect(steps).toEqual(["uploading", "reading", "almost"]);
    expect(sent.map((s) => s.url)).toEqual(["/api/vision", "/api/vision/job1", "/api/vision/job1", "/api/vision/job1"]);
    const ids = new Set(sent.map((s) => (s.init.headers as Record<string, string>)["x-trace"]));
    expect([ids.size, [...ids][0]]).toEqual([1, expect.stringMatching(/^[0-9a-f]{6}$/)]); // one trace for the whole reading
    expect(reports).toEqual([]);
  });

  test("an upload with no answer goes again with the same ID, on another connection", async () => {
    const { sent, id } = network(null, accepted(), done());
    const { steps, result } = start();
    await vi.advanceTimersByTimeAsync(UPLOAD_WAITS_MS[0] + POLL_MS);
    expect(await result).toBe("Shop");
    expect(steps).toEqual(["uploading", "uploading retrying", "reading"]);
    expect(sent.map((s) => s.init.credentials)).toEqual([undefined, "omit", "omit"]);
    expect(id(0)).toMatch(/^[0-9a-f]{32}$/);
    expect(id(1)).toBe(id(0));
  });

  test("a slow network gets longer each time, always for the same job, and then an error", async () => {
    const { sent, reports, id } = network(null, null, null);
    const { result } = start();
    await vi.advanceTimersByTimeAsync(UPLOAD_WAITS_MS.reduce<number>((a, b) => a + b, 0));
    expect(await result).toBe("no_reply");
    expect(sent).toHaveLength(3);
    expect(reports).toEqual([{ trace: (sent[0]!.init.headers as Record<string, string>)["x-trace"], step: "upload", error: "no_reply", version: "dev" }]);
    expect(new Set([id(0), id(1), id(2)]).size).toBe(1);
  });

  test("a lost poll costs seconds, not the reading: it is only asked again", async () => {
    const { sent } = network(accepted(), null, "offline", json({ error: "ask_again" }, 504), new Response("<html>", { status: 502 }), json({ error: "too_many" }, 429).clone(), reading(), done());
    const { steps, result } = start();
    await vi.advanceTimersByTimeAsync(POLL_WAIT_MS + POLL_MS * 2);
    expect(steps).toEqual(["uploading", "reading", "reading retrying"]);
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(sent.filter((s) => s.url === "/api/vision")).toHaveLength(1);
  // Five misses in a row is the limit.
    expect(await Promise.race([result, vi.advanceTimersByTimeAsync(POLL_MS * 4).then(() => result)])).toBe("no_reply");
  });

  test("an answer in between starts the count again", async () => {
    const miss = () => json({ error: "ask_again" }, 504);
    network(accepted(), ...Array.from({ length: POLL_MISSES - 1 }, miss), reading(), ...Array.from({ length: POLL_MISSES - 1 }, miss), done());
    const { result } = start();
    await vi.advanceTimersByTimeAsync(POLL_MS * (POLL_MISSES * 2));
    expect(await result).toBe("Shop");
  });

  test("after giving up, Try again goes back to the same job, until there is an answer", async () => {
    const photos = [photo()];
    const { id, sent } = network("offline", "offline", "offline", accepted(), done(), accepted(), done());
    expect(await start(photos).result).toBe("offline");
    const again = start(photos);
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(await again.result).toBe("Shop");
    expect(id(3)).toBe(id(0));
    const later = start(photos);
    await vi.advanceTimersByTimeAsync(POLL_MS);
    await later.result;
    expect(sent[5]!.url).toBe("/api/vision");
    expect(id(5)).not.toBe(id(0));
  });

  test.each([["read_failed", json({ error: "read_failed" }, 502), true], ["too_many", json({ error: "too_many" }, 429), false], ["live_off", json({ error: "demo_only" }, 503), false]] as const)(
    "%s stops at once; a new job only after a real failure", async (problem, reply, newJob) => {
      const photos = [photo()];
      const { id } = network(reply, "offline", "offline", "offline");
      expect(await start(photos).result).toBe(problem);
      await start(photos).result;
      expect(id(1) !== id(0)).toBe(newJob);
    });

  test("a reading that never ends is given up, but a phone that was asleep still gets a finished one", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url === "/api/vision" ? accepted() : reading()));
    const { result } = start();
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS + POLL_MS * 2);
    expect(await result).toBe("no_reply");
    network(accepted(), done());
    const slept = start();
    await vi.advanceTimersByTimeAsync(0);
    vi.setSystemTime(Date.now() + READ_LIMIT_MS * 3);
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(await slept.result).toBe("Shop");
  });

  test("going back stops it, during the upload and between polls", async () => {
    for (const wait of [0, POLL_MS / 2]) {
      const { sent } = network(...(wait ? [accepted()] : [null]));
      const stop = new AbortController();
      const { result } = start(undefined, stop.signal);
      await vi.advanceTimersByTimeAsync(wait);
      stop.abort();
      expect(await result).toBe("AbortError");
      await vi.advanceTimersByTimeAsync(60_000);
      expect(sent).toHaveLength(1);
    }
  });
});

describe("the screen while reading", () => {
  const html = (progress: Progress, problem: ReadProblem | null = null) =>
    renderToStaticMarkup(<LangProvider><Reading reader={{ problem, progress, again: () => {} }} /></LangProvider>);
  test.each([["uploading", "அனுப்பப்படுகிறது", "Uploading"], ["reading", "படிக்கிறது", "Reading"], ["almost", "கிட்டத்தட்ட", "Almost done"]] as const)("%s is in Tamil and English", (step, ta, en) => {
    const shown = html({ step, retrying: false });
    for (const text of [ta, en, "நொடி"]) expect(shown).toContain(text);
    expect(shown).not.toContain("Trying again");
    expect(html({ step, retrying: true })).toContain("Trying again");
  });
  test("a failure is in both languages with Try again, unless that would only pay for the same blank", () => {
    const at: Progress = { step: "reading", retrying: false };
    expect(html(at, "read_failed")).toContain("could not be read");
    expect(html(at, "read_failed")).toContain("மீண்டும் முயற்சி செய்</button>");
    expect(html(at, "nothing_found")).not.toContain("மீண்டும் முயற்சி செய்</button>");
    expect(html(at, "nothing_found")).toContain("படத்தை மாற்று</button>");
  });
});

describe("the server", () => {
  let visitors = 0;
  const headers = () => ({ "x-real-ip": `job-${visitors++}` });
  /** A freshly loaded copy of both routes, as in a new server process. */
  async function aProcess() {
    vi.resetModules();
    const [{ POST }, { GET }] = [await import("../app/api/vision/route"), await import("../app/api/vision/[id]/route")];
    return {
      post(id: string, kind = "pawn_ticket", last = 1) {
        const form = new FormData();
        form.append("kind", kind);
        form.append("request_id", id);
        form.append("page", new Blob([new Uint8Array([0xff, 0xd8, 0xff, last])]), "p.jpg");
        return POST(new Request("http://localhost/api/vision", { method: "POST", body: form, headers: headers() }));
      },
      poll: (id: string) => GET(new Request(`http://localhost/api/vision/${id}`, { headers: headers() }), { params: Promise.resolve({ id }) }),
    };
  }
  /** Sarvam as tested on 25 December 2026: the same Idempotency-Key gets the same job back. */
  function sarvam() {
    const state = { jobs: new Map<string, string>(), status: { status: "running", usage: { pages_processed: 0 } } as object, asked: [] as string[] };
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      state.asked.push(url.replace("https://api.sarvam.ai/doc-ai/v1/job/", ""));
      if (url.endsWith("/extract")) {
        const key = (init.headers as Record<string, string>)["Idempotency-Key"]!;
        if (!state.jobs.has(key)) state.jobs.set(key, `job-${state.jobs.size + 1}`);
        return json({ job_id: state.jobs.get(key), status: "pending" }, 201);
      }
      return json(url.endsWith("/status") ? state.status : { result: { shop: DOC.shop } });
    });
    return state;
  }

  test("uploads, polls and retries all work when each lands on a different process", async () => {
    const s = sarvam();
    const id = randomId();
    const first = await (await aProcess()).post(id);
    expect(first.status).toBe(202);
    const token = (await first.json()).id as string;
    const retried = (await (await (await aProcess()).post(id)).json()).id as string;
    expect(s.jobs.size).toBe(1); // one job, so one payment
    expect(readToken(retried)!.jobId).toBe(readToken(token)!.jobId);

    expect(await (await (await aProcess()).poll(token)).json()).toEqual({ state: "reading" });
    s.status = { status: "running", usage: { pages_processed: 1 } };
    expect(await (await (await aProcess()).poll(token)).json()).toEqual({ state: "almost" });
    s.status = { status: "completed" };
    const last = await (await aProcess()).poll(token);
    expect(last.headers.get("cache-control")).toBe("no-store");
    const body = await last.json();
    expect([body.state, body.document.shop.value]).toEqual(["done", "Shop"]);
    // Asked twice, as after a lost reply: the same answer, and still one job.
    expect((await (await (await aProcess()).poll(token)).json()).document).toEqual(body.document);
    expect(s.jobs.size).toBe(1);
  });

  test("another ID, type or photo is another job", async () => {
    const s = sarvam();
    const id = randomId();
    const { post } = await aProcess();
    for (const r of [post(id), post(randomId()), post(id, "gold_loan_letter"), post(id, "pawn_ticket", 2)]) expect((await r).status).toBe(202);
    expect(s.jobs.size).toBe(4);
    expect(submissionKey(id, "pawn_ticket", [new Uint8Array([1])])).toMatch(/^[0-9a-f]{64}$/);
  });

  test("a job ID that we did not sign, or that is over an hour old, never reaches Sarvam", async () => {
    const s = sarvam();
    const { poll } = await aProcess();
    const token = jobToken("pawn_ticket", "job-1");
    const flipped = token.slice(0, -2) + (token.at(-2) === "A" ? "B" : "A") + token.at(-1);
    for (const bad of ["job-1", token.replace("job-1", "job-2"), token.replace(/^p/, "g"), flipped, `${token}x`, jobToken("pawn_ticket", "job-1", Date.now() - TOKEN_MS - 1000)]) {
      expect((await poll(bad)).status).toBe(404);
    }
    expect(s.asked).toEqual([]);
    expect((await poll(token)).status).toBe(200);
  });

  test("a failed job is final; a Sarvam hiccup asks the phone to try again; neither shows data", async () => {
    const s = sarvam();
    const { post, poll } = await aProcess();
    const token = jobToken("pawn_ticket", "job-1");
    for (const status of ["failed", "rejected", "partially_completed"]) {
      s.status = { status };
      const r = await poll(token);
      expect([r.status, await r.json()]).toEqual([502, { error: "read_failed" }]);
    }
    for (const [status, want] of [[500, 504], [429, 504], [404, 502]] as const) {
      vi.stubGlobal("fetch", async () => json({ code: "X", message: "Secret Shop" }, status));
      const r = await poll(token);
      expect([status, r.status, JSON.stringify(await r.json()).includes("Secret")]).toEqual([status, want, false]);
    }
    vi.stubGlobal("fetch", async () => { throw new TypeError("no network"); });
    expect([(await poll(token)).status, (await post(randomId())).status]).toEqual([504, 504]);
    vi.stubGlobal("fetch", async () => json({}, 429));
    expect((await post(randomId())).status).toBe(429);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("Secret");
  });
});
