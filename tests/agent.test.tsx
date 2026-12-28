/** The voice agent: what its quote tool answers, who may call it, and the session proxy that keeps the key here. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Home } from "../components/home";
import { LangProvider } from "../components/lang";
import { SiteProvider } from "../components/site";
import { AGENT_NOTICE_SECONDS } from "../lib/app/agent_limits";
import { exampleFigures } from "../lib/app/example";
import { HOME, TALK, TALK_PROBLEM } from "../lib/app/strings";
import { problemOf } from "../lib/app/talk";
import { agentQuote, agentReadBack, ASK_AGAIN } from "../lib/rules/agent_quote";
import { spokenRupees } from "../lib/rules/tamil_numbers";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));
vi.mock("@vercel/functions", () => ({ getCache: () => ({ get: async () => null, set: async () => {} }) }));

const TODAY = "2026-12-25";
const ASKED = { principal: 50_000, pawn_date: "2026-03-10", rate: 12, rate_period: "year" };
const TAIL = "இது ஒரு மதிப்பீடு மட்டும். கடையின் விதிகள் மாறலாம். உங்கள் சீட்டை adagu-வில் ஸ்கேன் செய்யுங்கள்.";

describe("the quote", () => {
  test("repeats the four details, then the interest and total, then says it is an estimate", () => {
    // By hand: 10 March to 25 December is 290 days. 50,000 x 0.12 x 290 / 365 = 4,767.12.
    expect(agentQuote(ASKED, TODAY)).toEqual({
      figures: { days: 290, interestPaise: 476_712, totalPaise: 5_476_712 },
      answer: `ஐம்பதாயிரம் ரூபாய், வருஷத்துக்கு பன்னிரண்டு சதவீதம், மார்ச் பத்து 2026 முதல். இன்று வரை வட்டி ${spokenRupees(476_712)}. இன்று கட்ட வேண்டிய மொத்தம் ${spokenRupees(5_476_712)}. ${TAIL}`,
    });
  });
  test("1% a month is 12% a year, and is said as a month", () => {
    const monthly = agentQuote({ ...ASKED, rate: 1, rate_period: "month" }, TODAY);
    expect(monthly.figures).toEqual(agentQuote(ASKED, TODAY).figures);
    expect(monthly.answer).toContain("மாசத்துக்கு ஒரு சதவீதம்");
    expect(agentQuote({ ...ASKED, rate: 2 }, TODAY).figures!.interestPaise * 12).toBeCloseTo(agentQuote({ ...ASKED, rate: 2, rate_period: "month" }, TODAY).figures!.interestPaise, -2);
  });
  test.each([["50000", "12"], ["50000.0", "12.0"], [" 50000 ", 12]])("numbers sent as text (%s, %s) give the same figures as numbers", (principal, rate) =>
    expect(agentQuote({ ...ASKED, principal, rate }, TODAY)).toEqual(agentQuote(ASKED, TODAY)));
  test("40,000 and 50,000 are told apart, in the figures and in words", () => {
    const less = agentQuote({ ...ASKED, principal: 40_000 }, TODAY);
    expect(less.figures).toEqual({ days: 290, interestPaise: 381_370, totalPaise: 4_381_370 }); // 40,000 x 0.12 x 290 / 365 = 3,813.698...
    expect(less.answer.startsWith("நாற்பதாயிரம் ரூபாய்,")).toBe(true);
  });
  test.each([
    // By hand, to 27 December 2026: 356 days, 25,000 x 0.18 x 356 / 365 = 4,389.04; 292 days, 75,000 x 0.12 x 292 / 365 = 7,200.
    [{ principal: 25_000, pawn_date: "2026-01-05", rate: 1.5, rate_period: "month" }, { days: 356, interestPaise: 438_904, totalPaise: 2_938_904 }],
    [{ ...ASKED, principal: 75_000 }, { days: 292, interestPaise: 720_000, totalPaise: 8_220_000 }],
  ])("matches the hand check (%#)", (body, figures) => expect(agentQuote(body, "2026-12-27").figures).toEqual(figures));
  test("a decimal rate is exact, and a loan taken today owes nothing yet", () => {
    expect(agentQuote({ ...ASKED, rate: 1.25, rate_period: "month" }, TODAY).figures!.interestPaise).toBe(595_890); // 50,000 x 0.15 x 290 / 365 = 5,958.904
    expect(agentQuote({ ...ASKED, pawn_date: TODAY }, TODAY).figures).toEqual({ days: 0, interestPaise: 0, totalPaise: 5_000_000 });
  });
  test.each([[0.1, "month"], [5, "month"], [1, "year"], [60, "year"]])("%s a %s is accepted", (rate, rate_period) => expect(agentQuote({ ...ASKED, rate, rate_period }, TODAY).figures).not.toBeNull());
  test.each([[0.09, "month"], [5.01, "month"], [12, "month"], [0.9, "year"], [60.5, "year"], [0, "year"], [-2, "month"], [Number.NaN, "year"], [1e-7, "month"]])("%s a %s: check the rate", (rate, rate_period) =>
    expect(agentQuote({ ...ASKED, rate, rate_period }, TODAY)).toEqual({ answer: "தயவுசெய்து வட்டி விகிதத்தை சரிபார்க்கவும்", figures: null }));
  test.each([
    ["principal", 999, "principalRange"], ["principal", 1_00_00_001, "principalRange"], ["principal", "50,000", "principal"], ["principal", "5e4", "principal"], ["principal", "", "principal"], ["principal", "999", "principalRange"], ["principal", "5000.5", "principal"], ["principal", 5000.5, "principal"],
    ["pawn_date", "2026-12-26", "dateFuture"], ["pawn_date", "1999-12-31", "dateOld"], ["pawn_date", "10/03/2026", "date"], ["pawn_date", "2026-02-30", "date"],
    ["rate", "12%", "rate"], ["rate", "61", "rateRange"], ["rate_period", "week", "period"],
  ] as const)("%s %s is asked again", (field, value, why) => expect(agentQuote({ ...ASKED, [field]: value }, TODAY)).toEqual({ answer: ASK_AGAIN[why], figures: null }));
  test.each([["principal", "principal"], ["pawn_date", "date"], ["rate", "rate"], ["rate_period", "period"]] as const)("without %s it asks, and assumes nothing", (field, why) => {
    const { [field]: _, ...rest } = ASKED;
    expect(agentQuote(rest, TODAY)).toEqual({ answer: ASK_AGAIN[why], figures: null });
    expect(agentQuote({ ...ASKED, [field]: null }, TODAY).answer).toBe(ASK_AGAIN[why]);
  });
  test("no body at all asks for the amount", () => { for (const body of [null, undefined, "x", []]) expect(agentQuote(body, TODAY).answer).toBe(ASK_AGAIN.principal); });
});

describe("paying some months from now", () => {
  // The call of 28 December 2026: 40,000 from 1 June 2026 at 1.5% a month, asked "and if I don't pay for 2 months?"
  const [CALL, ON] = [{ principal: 40_000, pawn_date: "2026-06-01", rate: 1.5, rate_period: "month" }, "2026-12-28"];
  const NOW = { days: 210, interestPaise: 414_247, totalPaise: 4_414_247 }; // 7,200 x 210 / 365 = 4,142.4657...
  const PAST_A_YEAR = "அடகு வைத்து ஒரு வருடம் தாண்டினால் நகை ஏலத்துக்குப் போகும் அபாயம் உண்டு; உங்கள் சீட்டு அல்லது கடிதத்தில் உள்ள கடைசி தேதியைப் பாருங்கள்.";
  const START = "நாற்பதாயிரம் ரூபாய், மாசத்துக்கு ஒன்றரை சதவீதம், ஜூன் ஒன்று 2026 முதல்.";

  test.each([0, "0", null, "", undefined])("%s months is today's answer, unchanged", (months_ahead) => {
    expect(agentQuote({ ...CALL, months_ahead }, ON)).toEqual(agentQuote(CALL, ON));
    expect(agentQuote({ ...CALL, months_ahead }, ON).figures).toEqual(NOW);
    expect(agentReadBack({ ...CALL, months_ahead }, ON)).toBe(agentReadBack(CALL, ON));
  });
  test.each([
    // By hand: 28 February 2027 is 272 days, 7,200 x 272 / 365 = 5,365.4794...; 28 December 2027 is 575 days, 11,342.4657...
    [2, "இரண்டு மாசம்", { months: 2, on: "2027-02-28", interestPaise: 536_548, totalPaise: 4_536_548, extraPaise: 122_301 }, []],
    [12, "பன்னிரண்டு மாசம்", { months: 12, on: "2027-12-28", interestPaise: 1_134_247, totalPaise: 5_134_247, extraPaise: 720_000 }, [PAST_A_YEAR]],
  ])("%s months: the details, today, then, and the extra, in that order; past a year, the auction warning", (months_ahead, said, later, warning) => {
    const { answer, figures } = agentQuote({ ...CALL, months_ahead }, ON);
    expect(figures).toEqual({ ...NOW, later });
    expect(answer).toBe([START, `இன்று வரை வட்டி ${spokenRupees(414_247)}. இன்று கட்ட வேண்டிய மொத்தம் ${spokenRupees(4_414_247)}.`,
      `${said} கழித்து கட்டினால் வட்டி ${spokenRupees(later.interestPaise)}. அப்போது கட்ட வேண்டிய மொத்தம் ${spokenRupees(later.totalPaise)}. இன்று கட்டுவதை விட ${spokenRupees(later.extraPaise)} அதிகம்.`, ...warning, TAIL].join(" "));
    expect(agentQuote({ ...CALL, months_ahead: String(months_ahead) }, ON).answer).toBe(answer);
    expect(agentReadBack({ ...CALL, months_ahead }, ON)).toBe(`நீங்கள் சொன்னது: நாற்பதாயிரம் ரூபாய், ஜூன் ஒன்று 2026, மாசத்துக்கு ஒன்றரை சதவீதம், இன்றிலிருந்து ${said} கழித்து கட்டினால். சரியா?`);
  });
  test("the warning starts the day after one year, and today's answer never has it", () => {
    const said = (pawn_date: string, months_ahead: number) => agentQuote({ ...CALL, pawn_date, months_ahead }, ON).answer.includes(PAST_A_YEAR);
    expect([said("2026-02-28", 2), said("2026-02-27", 2), said("2025-06-01", 0)]).toEqual([false, true, false]);
  });
  test("a month from the 31st is the last day of a shorter month", () => expect(agentQuote({ ...CALL, months_ahead: 1 }, "2027-01-31").figures!.later!.on).toBe("2027-02-28"));
  test("one month is said as ஒரு மாசம்", () => expect(agentReadBack({ ...CALL, months_ahead: 1 }, ON)).toContain("இன்றிலிருந்து ஒரு மாசம் கழித்து"));
  test.each([[13, "monthsRange"], ["13", "monthsRange"], [-1, "months"], ["-1", "months"], [1.5, "months"], ["1.5", "months"], ["ஒன்றரை", "months"], ["later", "months"], ["2 months", "months"], [true, "months"], [Number.NaN, "months"]] as const)("%s months is asked again, with no figure", (months_ahead, why) => {
    expect(agentQuote({ ...CALL, months_ahead }, ON)).toEqual({ answer: ASK_AGAIN[why], figures: null });
    expect(agentReadBack({ ...CALL, months_ahead }, ON)).toBe(ASK_AGAIN[why]);
  });
});

describe("the read-back", () => {
  test.each([
    [ASKED, "நீங்கள் சொன்னது: ஐம்பதாயிரம் ரூபாய், மார்ச் பத்து 2026, வருஷத்துக்கு பன்னிரண்டு சதவீதம். சரியா?"],
    [{ principal: "25000", pawn_date: "2026-01-05", rate: "1.5", rate_period: "month" }, "நீங்கள் சொன்னது: இருபத்தைந்தாயிரம் ரூபாய், ஜனவரி ஐந்து 2026, மாசத்துக்கு ஒன்றரை சதவீதம். சரியா?"],
    [{ ...ASKED, principal: 75_000 }, "நீங்கள் சொன்னது: எழுபத்தைந்தாயிரம் ரூபாய், மார்ச் பத்து 2026, வருஷத்துக்கு பன்னிரண்டு சதவீதம். சரியா?"],
  ])("says the four details in our words (%#)", (body, said) => expect(agentReadBack(body, TODAY)).toBe(said));
  test.each([
    [0.5, "month", "மாசத்துக்கு அரை சதவீதம்"], [1.5, "month", "மாசத்துக்கு ஒன்றரை சதவீதம்"], ["2.50", "month", "மாசத்துக்கு இரண்டரை சதவீதம்"], [1.5, "year", "வருஷத்துக்கு ஒன்றரை சதவீதம்"],
    [1.25, "month", "மாசத்துக்கு ஒன்று புள்ளி இரண்டு ஐந்து சதவீதம்"], [3.5, "month", "மாசத்துக்கு மூன்று புள்ளி ஐந்து சதவீதம்"], [12.5, "year", "வருஷத்துக்கு பன்னிரண்டு புள்ளி ஐந்து சதவீதம்"], [2, "month", "மாசத்துக்கு இரண்டு சதவீதம்"],
  ])("a rate of %s a %s is said the same way in the read-back and the quote", (rate, rate_period, said) => {
    const body = { ...ASKED, rate, rate_period };
    expect(agentReadBack(body, TODAY)).toContain(`, ${said}. சரியா?`);
    expect(agentQuote(body, TODAY).answer).toContain(`, ${said}, `);
  });
  test("people are told where the recording and the transcript are kept, and for how long", () => {
    for (const said of [TALK.sent, TALK.privacy]) expect(said).toEqual({ ta: expect.stringContaining("ஒலிப்பதிவும் உரையும் Adagu-வின் Sarvam கணக்கில் 15 நாட்கள் வைக்கப்பட்டு பின் நீக்கப்படும்"), en: expect.stringContaining("recording and transcript are kept in Adagu's Sarvam account and deleted after 15 days") });
  });
  test("only our server is said not to save the details: the recording has them too", () =>
    expect(TALK.privacy).toEqual({ ta: expect.stringContaining("அதை எங்கள் சர்வர் சேமிப்பதில்லை"), en: expect.stringContaining("our server does not save them") }));
  test("5,000 and 50,000 never sound the same", () => expect(agentReadBack({ ...ASKED, principal: 5_000 }, TODAY)).toContain(" ஐயாயிரம் ரூபாய்,"));
  test("asks for exactly what the quote would ask for, and never says a figure we refused", () => {
    for (const bad of [null, { ...ASKED, principal: 999 }, { ...ASKED, principal: "50,000" }, { ...ASKED, pawn_date: "2026-12-26" }, { ...ASKED, pawn_date: null }, { ...ASKED, rate: 99 }, { ...ASKED, rate: null }, { ...ASKED, rate_period: "week" }])
      expect(Object.values(ASK_AGAIN)).toContain(agentReadBack(bad, TODAY)), expect(agentReadBack(bad, TODAY)).toBe(agentQuote(bad, TODAY).answer);
  });
});

let logged: string[];
let visitors = 0;
beforeEach(() => {
  logged = [];
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T10:00:00Z`) });
  vi.stubEnv("DEMO_ONLY", ""); vi.stubEnv("AGENT_DAILY_MINUTES", "");
  for (const l of ["info", "log", "warn", "error"] as const) vi.spyOn(console, l).mockImplementation((...a) => void logged.push(a.join(" ")));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const TOOLS = {
  quote: { load: () => import("../app/api/agent/quote/route"), says: (body: unknown) => agentQuote(body, TODAY).answer },
  readback: { load: () => import("../app/api/agent/readback/route"), says: (body: unknown) => agentReadBack(body, TODAY) },
};
describe.each(["quote", "readback"] as const)("POST /api/agent/%s", (tool) => {
  const TOKEN = "made-up-token";
  beforeEach(() => vi.stubEnv("AGENT_TOOL_TOKEN", TOKEN));
  const call = async (authorization: string | null, body: unknown = ASKED, who = `agent-${visitors++}`) =>
    (await TOOLS[tool].load()).POST(new Request("http://localhost/", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "x-real-ip": who, ...(authorization !== null && { authorization }) } }));

  test("answers with the sentence and nothing else, and logs none of it", async () => {
    const response = await call(`Bearer ${TOKEN}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: TOOLS[tool].says(ASKED) });
    expect(logged).toHaveLength(1);
    expect(JSON.parse(logged[0]!)).toMatchObject({ route: `agent_${tool}`, error: null });
    expect(logged[0]).not.toMatch(/50000|2026|year|ரூபாய்|made-up/);
  });
  test.each([["no token", null], ["a wrong token", "Bearer nope"], ["the token without Bearer", TOKEN], ["an empty one", "Bearer "]])("%s is refused, with no figure", async (_, sent) => {
    const response = await call(sent);
    expect([response.status, await response.json()]).toEqual([401, { error: "unauthorized" }]);
  });
  test("with no token set on the server, everything is refused", async () => {
    vi.stubEnv("AGENT_TOOL_TOKEN", "");
    for (const sent of [null, "Bearer ", "Bearer undefined"]) expect((await call(sent)).status).toBe(401);
  });
  test("a bad detail is a sentence to speak, not an error", async () => {
    for (const [body, answer] of [[{ ...ASKED, rate: 99 }, ASK_AGAIN.rateRange], ["not json", ASK_AGAIN.principal], ["x".repeat(2_000), ASK_AGAIN.principal]] as const) {
      const response = await call(`Bearer ${TOKEN}`, body);
      expect([response.status, await response.json()]).toEqual([200, { answer }]);
    }
  });
  test("slows down one address, wrong tokens included", async () => {
    const all: number[] = [];
    for (let i = 0; i < 31; i++) all.push((await call("Bearer nope", ASKED, "one")).status);
    expect([all[29], all[30]]).toEqual([401, 429]);
  });
});

describe("GET /api/agent/session", () => {
  const KEY = "made-up-agent-key";
  let asked: { url: string; key: string | null }[];
  let answer: () => Response;
  beforeEach(() => {
    asked = [];
    answer = () => Response.json({ url: "wss://apps.sarvam.ai/ws?sig=abc", reference_id: "r1", extra: "x" });
    for (const [name, value] of [["SARVAM_AGENT_API_KEY", KEY], ["SARVAM_ORG_ID", "our-org"], ["SARVAM_WORKSPACE_ID", "our-space"], ["SARVAM_AGENT_ID", "our-agent"]] as const) vi.stubEnv(name, value);
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { asked.push({ url, key: new Headers(init.headers).get("x-api-key") }); return answer(); });
  });
  const call = async (headers: Record<string, string> = {}, who = `talker-${visitors++}`) =>
    (await import("../app/api/agent/session/[...path]/route")).GET(new Request("http://localhost/api/agent/session/orgs/other/workspaces/other/apps/other/url", { headers: { "x-real-ip": who, ...headers } }));

  test("reaches only our agent, and sends back the address without the key", async () => {
    const response = await call();
    const text = await response.text();
    expect([response.status, JSON.parse(text)]).toEqual([200, { url: "wss://apps.sarvam.ai/ws?sig=abc", reference_id: "r1" }]);
    expect(asked).toEqual([{ url: "https://apps.sarvam.ai/api/app-runtime/orgs/our-org/workspaces/our-space/apps/our-agent/url?interaction_type=call", key: KEY }]);
    expect(text + logged.join()).not.toContain(KEY);
  });
  test("20 minutes a day is six talks of 3, and the seventh is refused before Sarvam is asked", async () => {
    const all: number[] = [];
    for (let i = 0; i < 7; i++) all.push((await call()).status);
    expect(all).toEqual([200, 200, 200, 200, 200, 200, 503]);
    expect(asked).toHaveLength(6);
  });
  test("AGENT_DAILY_MINUTES=0, DEMO_ONLY and a missing key each turn it off", async () => {
    for (const [name, value] of [["AGENT_DAILY_MINUTES", "0"], ["DEMO_ONLY", "true"], ["SARVAM_AGENT_API_KEY", ""]] as const) {
      vi.stubEnv(name, value);
      expect((await call()).status).toBe(503);
    }
    expect(asked).toHaveLength(0);
  });
  test("another website cannot open a session, and one visitor gets three a minute", async () => {
    expect((await call({ "sec-fetch-site": "cross-site" })).status).toBe(403);
    const all: number[] = [];
    for (let i = 0; i < 4; i++) all.push((await call({}, "same")).status);
    expect(all).toEqual([200, 200, 200, 429]);
  });
  test.each([
    ["an error", () => Response.json({ error: `bad ${KEY}` }, { status: 401 })],
    ["an address that is not Sarvam's", () => Response.json({ url: "wss://sarvam.ai.example.com/ws", reference_id: "r" })],
    ["an address with our key in it", () => Response.json({ url: `wss://apps.sarvam.ai/ws?key=${KEY}`, reference_id: "r" })],
  ])("%s from Sarvam is not passed on", async (_, given) => {
    answer = given;
    const response = await call();
    expect([response.status, await response.json()]).toEqual([502, { error: "agent_failed" }]);
    expect(logged.join()).not.toContain(KEY);
  });
});

describe("the button", () => {
  const page = (talk: boolean, demoOnly = false) => renderToStaticMarkup(<LangProvider initial="ta"><SiteProvider demoOnly={demoOnly}><Home example={exampleFigures()} talk={talk} /></SiteProvider></LangProvider>);
  test("says where the voice goes, and is there only when the agent is set up and live calls are on", () => {
    for (const said of ["Adagu-வுடன் பேசுங்கள்", "உங்கள் பேச்சைப் புரிந்துகொள்ள குரல் Sarvam-க்குச் செல்லும். ஒலிப்பதிவும் உரையும் Adagu-வின் Sarvam கணக்கில் 15 நாட்கள் வைக்கப்பட்டு பின் நீக்கப்படும்.", TALK.privacy.ta]) {
      expect(page(true)).toContain(said);
      expect(page(false)).not.toContain(said);
      expect(page(true, true)).not.toContain(said);
    }
  });
  test("What's new: titles in both languages, descriptions in the chosen one, below the buttons, and nothing about talking while there is no talk button", () => {
    const html = page(true);
    for (const { title, text } of [HOME.newTalk, ...HOME.news]) {
      for (const said of [title.ta, title.en, text.ta]) expect(html).toContain(renderToStaticMarkup(<>{said}</>));
      expect(html).not.toContain(renderToStaticMarkup(<>{text.en}</>));
    }
    expect(html.indexOf(HOME.isNew.ta)).toBeGreaterThan(html.indexOf('href="/demo/'));
    expect(html.indexOf(HOME.isNew.ta)).toBeLessThan(html.indexOf(HOME.how.ta));
    for (const hidden of [page(false), page(true, true)]) {
      expect(hidden).not.toContain(HOME.newTalk.title.ta);
      expect(hidden).toContain(HOME.news[0].title.ta);
    }
  });
  test("our server's refusal reaches the person as its own sentence", () => {
    expect(problemOf(new Error('Server error: {"error":"daily_cap"}'))).toBe("daily_cap");
    expect(problemOf(new Error('Rate limit exceeded. {"error":"too_many"}'))).toBe("too_many");
    expect(problemOf(new Error("anything"))).toBe("agent_failed");
    expect(TALK_PROBLEM.daily_cap.ta).toContain("நாளை");
  });
});

describe("the 3-minute limit, on the phone", () => {
  const MINUTE = 60_000;
  let say: (state: string) => void;
  let hangUp: () => void;
  let stops: number;
  const seen: string[] = [];
  const begin = async () => {
    const { startTalk } = await import("../lib/app/talk");
    return startTalk("abc123", { onState: (now) => seen.push(now), onNearEnd: () => seen.push("near end"), onEnd: (timeUp) => seen.push(timeUp ? "time up" : "ended") }, () => false);
  };
  beforeEach(() => {
    seen.length = 0; stops = 0;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
    vi.doMock("@sarvam/voice-agents-sdk/browser", () => ({
      AgentState: { LISTENING: "l", SPEAKING: "s" }, InteractionType: { CALL: "call" }, BrowserAudioInterface: class {},
      ConversationAgent: class {
        gone = new Promise<void>((done) => { hangUp = done; });
        constructor({ stateCallback }: { stateCallback: (state: string) => void }) { say = stateCallback; }
        async start() {}
        async waitForConnect() { return true; }
        waitForDisconnect() { return this.gone; }
        async stop() { stops++; say("l"); hangUp(); }
      },
    }));
  });
  afterEach(() => vi.doUnmock("@sarvam/voice-agents-sdk/browser"));

  test("the notice comes 30 seconds before the end, then the limit ends the talk and says why, once", async () => {
    await begin();
    say("s");
    await vi.advanceTimersByTimeAsync(2.5 * MINUTE - 1);
    expect(seen).toEqual(["speaking"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(seen).toEqual(["speaking", "near end"]);
    await vi.advanceTimersByTimeAsync(30_000 - 1);
    expect([seen.length, stops]).toEqual([2, 0]);
    await vi.advanceTimersByTimeAsync(1);
    expect([seen, stops]).toEqual([["speaking", "near end", "time up"], 1]); // What the SDK says while closing is not shown.
  });
  test.each([["the person", (talk: { stop: () => void }) => talk.stop()], ["Sarvam", () => hangUp()]])("ended early by %s, it never says the time is up", async (_, by) => {
    by(await begin());
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    expect([seen, stops]).toEqual([["ended"], 1]);
  });
  test("the sentences are the agreed ones, and match the notice's length", () => {
    expect([TALK.nearEnd, TALK.timeUp]).toEqual([{ ta: `இன்னும் ${AGENT_NOTICE_SECONDS} வினாடிகள்`, en: `${AGENT_NOTICE_SECONDS} seconds left` }, { ta: "நேரம் முடிந்தது. மீண்டும் பேச பட்டனை அழுத்துங்கள்.", en: "Time's up. Tap the button to talk again." }]);
  });
});
