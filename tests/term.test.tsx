/** Translating one printed sentence, live. No test calls Sarvam. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/translate/route";
import { AnswerLangProvider, type AnswerLang } from "../components/answer_lang";
import { LangProvider } from "../components/lang";
import { DemoFrame, SiteProvider } from "../components/site";
import { printedTerms, TermsCard } from "../components/terms_card";
import { translateTerm } from "../lib/app/ask";
import { askBody } from "../lib/app/ask_body";
import { checkTerm, TERM_LANGS, termSource, writeOut } from "../lib/rules/term";
import { resultOf } from "../scripts/ask_check";

const RULE = "Interest is 14% per annum, charged by the day on a 365-day year.";
const HINDI = "ब्याज 14% प्रति वर्ष है, जो 365 दिनों के वर्ष पर प्रतिदिन लगाया जाता है।";
let calls: { url: string; body: any }[];
let logged: string[];
let visitors = 0;
const mayura = (reply: () => Response) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, body: JSON.parse(String(init.body)) }); return reply(); }));
const post = (body: unknown, who = `term-${visitors++}`) => POST(new Request("http://localhost/", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "x-real-ip": who } }));
beforeEach(() => {
  calls = []; logged = [];
  vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.stubEnv("DAILY_TRANSLATE_CAP", "1000");
  for (const l of ["info", "log", "warn", "error"] as const) vi.spyOn(console, l).mockImplementation((...a) => void logged.push(a.join(" ")));
  mayura(() => Response.json({ translated_text: HINDI }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the check", () => {
  test.each([
    ["the same numbers", HINDI, null],
    ["numbers in Hindi digits", HINDI.replace("14", "१४").replace("365", "३६५"), null],
    ["a changed number", HINDI.replace("14", "15"), "changed_number"],
    ["a lost number", HINDI.replace("365 दिनों के", "पूरे"), "changed_number"],
    ["a number added", `${HINDI} 5`, "changed_number"],
    ["an English word left in", HINDI.replace("ब्याज", "interest"), "other_script"],
    ["another language", "வட்டி 14%, 365", "other_script"],
    ["no words", "14% 365", "empty"],
  ])("%s", (_, text, fault) => expect(checkTerm(RULE, text, "hi")).toBe(fault));
  test("commas do not matter, but the decimal point and each part of 1/30 do", () => {
    expect(checkTerm("Pay ₹1,00,000 at 1.5% on 1/30.", "₹100000 పై 1.5% 1/30 చెల్లించండి.", "te")).toBeNull();
    expect(checkTerm("Pay at 1.5%.", "15% చెల్లించండి.", "te")).toBe("changed_number");
    expect(checkTerm("Charged at 1/30.", "1 చెల్లించండి.", "te")).toBe("changed_number");
  });
  test("what Mayura really returned for sample L1's rule passes", () => {
    expect(checkTerm(printedTerms(resultOf("L1"))[0]!.text, "പലിശ നിരക്ക് പ്രതിവർഷം 24% ആണ്. എന്നിരുന്നാലും, താഴെ പറയുന്ന കാലയളവുകളിൽ പലിശ അടച്ചാൽ മുഴുവൻ കാലയളവിലും കുറഞ്ഞ നിരക്ക് ബാധകമാണ്:", "ml")).toBeNull();
  });
  test("a sentence is not sent when it is already in that language, has no words or is too long", () => {
    expect([termSource(RULE, "ta"), termSource("மாதம் 2% வட்டி", "or"), termSource("மாதம் 2% வட்டி", "ta"), termSource("14%", "hi"), termSource("x".repeat(1001), "hi")]).toEqual(["en", "ta", null, null, null]);
  });
});

test("p.a. and p.m. are written out, but a time of day is not a rate", () => {
  expect(writeOut("Rate of interest is 24% p.a. However, a lower rate")).toBe("Rate of interest is 24% per annum. However, a lower rate");
  expect(writeOut("Interest 26 p.a. if paid late")).toBe("Interest 26 per annum if paid late");
  expect(writeOut("2% p.m.")).toBe("2% per month.");
  expect(writeOut("Open until 5 p.m. Pay at the shop")).toBe("Open until 5 p.m. Pay at the shop");
  expect(writeOut(RULE)).toBe(RULE);
});

describe("the route", () => {
  test("sends that sentence and nothing else, and does not log it", async () => {
    const response = await post({ text: RULE, to: "hi" });
    expect([response.status, await response.json()]).toEqual([200, { text: HINDI }]);
    expect(calls).toEqual([{ url: "https://api.sarvam.ai/translate", body: { input: RULE, source_language_code: "en-IN", target_language_code: "hi-IN", model: "mayura:v1", mode: "formal", numerals_format: "international" } }]);
    expect(logged.join("\n")).toContain('"route":"translate","step":"translate"');
    expect(logged.join("\n")).not.toMatch(/annum|ब्याज|365/);
  });
  test("a translation that fails the check is not sent to the phone", async () => {
    mayura(() => Response.json({ translated_text: HINDI.replace("14", "41") }));
    const response = await post({ text: RULE, to: "hi" });
    expect([response.status, await response.json()]).toEqual([200, { text: null }]);
    expect(logged.join("\n")).toContain('"cause":"changed_number","fallback":true');
  });
  test("Mayura failing is an error, with one try", async () => {
    mayura(() => Response.json({}, { status: 500 }));
    const response = await post({ text: RULE, to: "hi" });
    expect([response.status, await response.json(), calls.length]).toEqual([502, { error: "translate_failed" }, 1]);
  });
  test("anything else is refused before a call", async () => {
    for (const body of ["", "null", "[]", {}, { text: RULE }, { text: RULE, to: "en" }, { text: RULE, to: "toString" }, { text: 5, to: "hi" }, { text: "மாதம்", to: "ta" }, { text: "x".repeat(1001), to: "hi" }, { text: "x".repeat(6000), to: "hi" }]) expect((await post(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    expect(calls).toHaveLength(0);
  });
  test("one visitor gets 6 a minute, everyone gets the daily cap, and DEMO_ONLY turns it off", async () => {
    for (let i = 0; i < 6; i++) expect((await post({ text: RULE, to: "hi" }, "busy")).status).toBe(200);
    expect((await post({ text: RULE, to: "hi" }, "busy")).status).toBe(429);
    vi.stubEnv("DAILY_TRANSLATE_CAP", "0");
    const capped = await post({ text: RULE, to: "hi" });
    expect([capped.status, await capped.json()]).toEqual([503, { error: "daily_cap" }]);
    vi.stubEnv("DEMO_ONLY", "true");
    expect(await (await post({ text: RULE, to: "hi" })).json()).toEqual({ error: "demo_only" });
    expect(calls).toHaveLength(6);
  });
});

describe("the phone", () => {
  test("null means show the printed sentence; a failure and the cap are told apart", async () => {
    const reply = (body: object, status = 200) => vi.stubGlobal("fetch", async () => Response.json(body, { status }));
    reply({ text: null });
    expect(await translateTerm(RULE, "hi", "a1b2c3")).toBeNull();
    reply({ error: "translate_failed" }, 502);
    await expect(translateTerm(RULE, "hi", "a1b2c3")).rejects.toMatchObject({ problem: "translate_failed" });
    reply({ error: "daily_cap" }, 503);
    await expect(translateTerm(RULE, "hi", "a1b2c3")).rejects.toMatchObject({ problem: "daily_cap" });
    reply({});
    await expect(translateTerm(RULE, "hi", "a1b2c3")).rejects.toMatchObject({ problem: "translate_failed" });
  });
  const card = (id: string, to: AnswerLang = "ta", { demo = false, demoOnly = false, lang = "en" as "ta" | "en" } = {}) => {
    const inside = <AnswerLangProvider initial={to}><TermsCard result={resultOf(id)} /></AnswerLangProvider>;
    return renderToStaticMarkup(<LangProvider initial={lang}><SiteProvider demoOnly={demoOnly}>{demo ? <DemoFrame voice={{}}>{inside}</DemoFrame> : inside}</SiteProvider></LangProvider>);
  };
  test("a letter has its interest rule and its auction clause; a ticket has its interest rule", () => {
    expect(printedTerms(resultOf("L1")).map(({ id }) => id)).toEqual(["rule", "default"]);
    expect(card("L1")).toContain("the lender may auction the ornaments");
    expect(card("L1").match(/<button/g)).toHaveLength(2);
    expect(printedTerms(resultOf("T2"))).toEqual([{ id: "rule", text: RULE }]);
    expect(card("T2").match(/<button/g)).toHaveLength(1);
  });
  test("the button is in the app's language and names the answer language", () => {
    expect(card("T2", "pa")).toContain('Translate this term (<span lang="pa">ਪੰਜਾਬੀ</span>)');
    expect(card("T2", "ta", { lang: "ta" })).toContain('இதை என் மொழியில் படி (<span lang="ta">தமிழ்</span>)');
  });
  test("a sample says it is live; DEMO_ONLY shows the sentence without a button", () => {
    expect(card("L1", "hi", { demo: true })).toContain("This is translated live");
    const off = card("L1", "hi", { demo: true, demoOnly: true });
    expect(off).toContain("the lender may auction the ornaments");
    expect(off).not.toMatch(/<button|Sarvam/);
  });
  test("a question still does not carry the ticket's own words, or name them", () => {
    for (const id of ["T1", "T2", "L1"]) expect(JSON.stringify(askBody("?", resultOf(id)))).not.toMatch(/interestRule|per month\.|charged by the day|auction/);
  });
  test("every answer language can be asked for", () => expect(TERM_LANGS).toHaveLength(10));
});
