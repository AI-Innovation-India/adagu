import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import DemoLayout from "../app/demo/layout";
import DemoTicketPage from "../app/demo/[id]/page";
import DemoAll from "../app/demo/all/page";
import { POST as explain } from "../app/api/explain/route";
import { POST as speak } from "../app/api/speak/route";
import { POST as vision } from "../app/api/vision/route";
import { ConfirmForm } from "../components/confirm_form";
import { LangProvider } from "../components/lang";
import readings from "../data/samples/demo/readings.json";
import voice from "../data/samples/demo/voice.json";
import { DEMO, demoTickets } from "../lib/app/demo";
import { DEMO_DATE } from "../lib/app/demo_date";
import { demoWords } from "../lib/app/demo_words";
import { homeCard } from "../lib/app/home";
import { gate, PER_MINUTE, withBody } from "../lib/app/live";
import { formatPaise } from "../lib/rules/interest";
import { letterInterest } from "../lib/rules/letter";
import { demoTexts } from "../scripts/demo_texts";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) })); // no router is mounted here

const key = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { documents: any[] };

describe("demo", () => {
  test("uses the unedited readings, and the rules give the answer key's figures", () => {
    const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")).documents;
    const { L1photo: _photo, ...letters } = read("letters_extract");
    expect(readings.documents).toEqual({ ...read("m00_photographed_extract"), ...letters });
    expect(DEMO).toHaveLength(8);
    for (const ticket of demoTickets()) {
      const { computed } = key.documents.find((d) => d.id === ticket.id);
      expect(formatPaise(homeCard(ticket, DEMO_DATE).result!.interest.totalPaise), ticket.id).toBe(computed.total_payable);
    }
  });
  test("sample L1, now the whole page, matches the answer key in every figure", () => {
    const { fields: f, computed: c } = key.documents.find((d) => d.id === "L1");
    const { result } = homeCard(demoTickets().find((t) => t.id === "L1")!, DEMO_DATE);
    if (result?.kind !== "gold_loan_letter") throw new Error("L1 is not a letter");
    const { facts, interest, maturity } = result;
    expect([facts.principalPaise, facts.startDate, formatPaise(facts.processingFeePaise), facts.period]).toEqual([f.principal * 100, f.loan_date, "0.00", { n: f.period_months, unit: "month" }]);
    expect(facts.slabs).toMatchObject(f.rate_slabs.map((s: any) => ({ withinDays: s.within_days, rate: s.rate, unit: s.unit })));
    expect([interest.daysElapsed, formatPaise(interest.interestPaise), formatPaise(interest.totalPaise), formatPaise(interest.netPaidOutPaise)]).toEqual([c.days_elapsed, c.interest_owed, c.total_payable, c.net_disbursed]);
    expect(c.tiers.findIndex((t: any) => t.applies)).toBe(interest.slabIndex);
    expect(interest.next).toMatchObject({ starts: c.next_slab_starts.date, daysUntil: c.next_slab_starts.days_from_as_of });
    expect(maturity).toEqual({ date: c.maturity_date, daysLeft: c.days_to_maturity });
    c.tiers.forEach((tier: any, i: number) => {
      const at = letterInterest({ ...facts, loanDate: facts.startDate, asOf: DEMO_DATE, slabs: [{ ...facts.slabs[i]!, withinDays: null }] });
      expect(at.ok && formatPaise(at.interestPaise), tier.slab).toBe(tier.interest_for_elapsed_days);
    });
  });
  test("every text a demo screen can speak has its saved file, and every photo exists", () => {
    const files = voice.files as Record<string, string>;
    for (const [name, text] of demoTexts()) expect(files[text], name).toBe(`${name}.m4a`);
    expect(Object.keys(files)).toHaveLength(demoTexts().length);
    for (const file of [...Object.values(files), ...DEMO.flatMap((d) => d.photos.map((p) => p.replace("/demo-files/", ""))) ]) expect(existsSync(`data/samples/demo/${file}`), file).toBe(true);
  });
  test("the label is on the demo screens, with the legal notice beside the law rows", () => {
    const html = renderToStaticMarkup(<LangProvider><DemoLayout><DemoAll /></DemoLayout></LangProvider>);
    expect(html).toContain("DEMO / மாதிரி");
    expect(html).toContain("இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல.");
    expect(html).toContain('href="/demo/T1"');
  });
  const page = async (id: string) => renderToStaticMarkup(<LangProvider><DemoLayout>{await DemoTicketPage({ params: Promise.resolve({ id }) })}</DemoLayout></LangProvider>);
  test("every sample opens on its result, with a link to what was read", async () => {
    for (const { id } of DEMO) {
      const html = await page(id);
      expect(html, id).toContain('data-figure="total"');
      expect(html, id).toContain('<a href="?screen=check" class="see-read">படித்த விவரங்களைப் பார்</a>');
      expect(html, id).not.toContain('type="submit" class="main"');
    }
  });
  test("a sample names its day instead of today", async () => {
    expect(await page("T3")).toContain("25 டிசம்பர் அன்றே கட்டினால், ₹120.00 மிச்சமாகும்.");
    for (const { id } of DEMO) expect(await page(id), id).not.toContain("இன்றே");
    expect(demoWords("இன்றே கேளுங்கள்.", "spoken")).toBe("டிசம்பர் இருபத்தைந்தாம் தேதி அன்றே கேளுங்கள்.");
    expect(demoWords("Ask the shop today.")).toBe("Ask the shop on 25 December.");
  });
  test("Confirm cannot be pressed before the page is running", () =>
    expect(renderToStaticMarkup(<LangProvider><ConfirmForm initial={demoTickets()[0]!.draft} initialOwner="" photos={[]} asOf={DEMO_DATE} onConfirm={() => {}} /></LangProvider>)).toMatch(/<button type="submit" class="main" disabled="">/));
});

describe("live calls", () => {
  let fetched: ReturnType<typeof vi.fn>;
  beforeEach(() => { fetched = vi.fn(async () => Response.json({}, { status: 500 })); vi.stubGlobal("fetch", fetched); vi.stubEnv("SARVAM_API_KEY", "test-key"); for (const l of ["info", "error"] as const) vi.spyOn(console, l).mockImplementation(() => {}); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const from = (ip: string, body: BodyInit = "{}") => new Request("http://localhost/api", { method: "POST", body, headers: { "x-vercel-forwarded-for": ip } });

  test("DEMO_ONLY=true refuses every live route before anything is sent", async () => {
    vi.stubEnv("DEMO_ONLY", "true");
    for (const route of [vision, speak, explain]) {
      const response = await route(from("10.0.0.1", JSON.stringify({ text: "வணக்கம்" })));
      expect([response.status, await response.json()]).toEqual([503, { error: "demo_only" }]);
    }
    expect(fetched).not.toHaveBeenCalled();
  });
  test.each(["", "false", "0"])("DEMO_ONLY=%s leaves them on", (value) => { vi.stubEnv("DEMO_ONLY", value); expect(gate(from(`10.0.1.${value.length}`), "vision")).toBeNull(); });
  test("one visitor is limited per route and minute; others are not", () => {
    const start = 1_000_000;
    for (let i = 0; i < PER_MINUTE.vision; i++) expect(gate(from("10.0.0.2"), "vision", start + i)).toBeNull();
    const refused = gate(from("10.0.0.2"), "vision", start + 20_000)!;
    expect([refused.status, refused.headers.get("retry-after")]).toEqual([429, "40"]);
    expect(gate(from("10.0.0.3"), "vision", start + 20_000)).toBeNull();
    expect(gate(from("10.0.0.2"), "speak", start + 20_000)).toBeNull();
    expect(gate(from("10.0.0.2"), "vision", start + 60_000)).toBeNull();
  });
  test("addresses from one IPv6 network count as one visitor", () => {
    for (let i = 0; i < PER_MINUTE.vision; i++) expect(gate(from(`2001:db8:1:2::${i}`), "vision")).toBeNull();
    expect(gate(from("2001:db8:1:2::99"), "vision")!.status).toBe(429);
    expect(gate(from("2001:db8:1:3::99"), "vision")).toBeNull();
  });
  test("a body over the limit is stopped even when no length is given", async () => {
    let pulled = 0;
    const body = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(1000)); } });
    expect(await withBody(new Request("http://localhost", { method: "POST", body, duplex: "half" } as RequestInit), 5000)).toBeNull();
    expect(pulled).toBeLessThan(10);
  });
});

test("check_bundle fails on a key in server code, a key name in a browser file, and a stray image", () => {
  const dir = mkdtempSync(join(tmpdir(), "adagu-"));
  const run = (files: Record<string, string | Uint8Array>) => {
    rmSync(join(dir, ".next"), { recursive: true, force: true });
    for (const [name, content] of Object.entries({ ".next/static/a.js": "ok", ...files })) { mkdirSync(join(dir, name, ".."), { recursive: true }); writeFileSync(join(dir, name), content); }
    try { execFileSync(process.execPath, [resolve("scripts/check_bundle.mjs")], { cwd: dir, env: { ...process.env, SARVAM_API_KEY: "made-up-key", SARVAM_TTS_MODEL: "made-up-model", DEMO_ONLY: "" }, stdio: "pipe" }); return "ok"; } catch (e) { return String((e as { stderr: Buffer }).stderr); }
  };
  try {
    expect(run({})).toBe("ok");
    expect(run({ ".next/server/chunks/x.js": "process.env.SARVAM_API_KEY" })).toBe("ok");
    expect(run({ ".next/server/chunks/x.js": "made-up-model" })).toContain("contains the value of SARVAM_TTS_MODEL");
    expect(run({ ".next/static/x.js": "SARVAM_API_KEY" })).toContain("contains the name SARVAM_API_KEY");
    expect(run({ ".next/static/media/x.bin": new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) })).toContain("not in data/samples/");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 20_000);
