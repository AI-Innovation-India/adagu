import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST as speak } from "../app/api/speak/route";
import { AnswerLangPicker, AnswerLangProvider, OtherAnswer } from "../components/answer_lang";
import { LangProvider } from "../components/lang";
import { DemoFrame } from "../components/site";
import { ResultView } from "../components/result_view";
import data from "../data/translations.json";
import voiceOther from "../data/samples/demo/voice_other.json";
import { savedQuestions } from "../lib/app/demo_questions";
import { answerFrom, factsFor, notToldLines } from "../lib/rules/answer";
import { resultSummary, summaryLines } from "../lib/rules/explanation";
import { LAWS } from "../lib/rules/laws";
import { EN, type LineKey } from "../lib/rules/lines_en";
import { answerIn, checkTranslation, line, SAVED, splitSentences, TRANSLATED, type Line, type TranslatedLang, type Translations } from "../lib/rules/translated";
import { translate } from "../lib/sarvam/translate";
import { resultOf } from "../scripts/ask_check";
import { otherTexts } from "../scripts/demo_texts";

const SAMPLES = ["T1", "T2", "T3", "T4", "T5", "L1", "L2", "L3"];
const PAY_BY = EN.payBy;
const GOOD = SAVED.hi[PAY_BY]!;
const L1 = () => summaryLines(resultOf("L1"))!.lines;
/** The saved translations with one of them replaced. */
const broken = (text: string | null): Translations => ({ ...SAVED, hi: { ...SAVED.hi, [PAY_BY]: text } });
beforeEach(() => { vi.spyOn(console, "info").mockImplementation(() => {}); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** Read twice, from other words the second time, and still wrong: the jewel became a receipt, then a necklace; and the company was the one to pay. Answers with one of these are in English. */
const SET_ASIDE: Record<TranslatedLang, LineKey[]> = { hi: [], te: [], kn: [], ml: [], bn: [], mr: ["deadlinePassed", "clauseTopUp"], gu: [], or: [], pa: [] };
/** Not sent to Mayura yet, so an answer with one of these is in English. */
const NOT_YET: LineKey[] = ["companyLoan", "companyTerms"];
const setAside = (lang: TranslatedLang) => SET_ASIDE[lang].map((key) => EN[key] as string);
/** In this language, or in English because of a sentence that was set aside, and for no other reason. */
const expectSaid = (lang: TranslatedLang, lines: readonly Line[], about: string) =>
  expect(answerIn(lang, lines).lang, about).toBe(lines.some(({ key }) => setAside(lang).includes(EN[key])) ? "en" : lang);

describe("the check on a translation", () => {
  test("every sentence has a translation, but for those that were set aside or not sent yet", () => {
    for (const lang of TRANSLATED) {
      expect(Object.values(EN).filter((source) => SAVED[lang][source] === undefined), lang).toEqual(NOT_YET.map((key) => EN[key]));
      expect(Object.values(EN).filter((source) => SAVED[lang][source] === null), lang).toEqual(setAside(lang));
    }
  });
  test("reworded English has the same placeholders as the sentence it stands for", () => {
    const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [lang, pairs] of Object.entries(data.reworded)) for (const [source, sent] of Object.entries(pairs)) {
      expect(slots(sent), `${lang}: ${sent}`).toEqual(slots(source));
      expect(SAVED[lang as TranslatedLang][source], sent).toEqual(expect.any(String));
    }
  });
  test("what Mayura really returned passes", () => {
    for (const lang of TRANSLATED) for (const source of Object.keys(SAVED[lang]).filter((s) => SAVED[lang][s] !== null)) expect(checkTranslation(source, SAVED[lang][source], lang), `${lang}: ${source}`).toBeNull();
  });
  test.each([
    ["a lost placeholder", GOOD.replace("{AMOUNT}", ""), "lost_placeholder"],
    ["a translated placeholder", GOOD.replace("{DATE}", "{तारीख}"), "lost_placeholder"],
    ["a placeholder used twice", `${GOOD} {DATE}`, "lost_placeholder"],
    ["another placeholder in its place", GOOD.replace("{AMOUNT}", "{DAYS}"), "lost_placeholder"],
    ["a broken brace", GOOD.replace("{AMOUNT}", "AMOUNT}"), "lost_placeholder"],
    ["a digit", GOOD.replace("उससे", "5 दिन"), "has_digit"],
    ["a Hindi digit", GOOD.replace("उससे", "५ दिन"), "has_digit"],
    ["a figure in place of a placeholder", GOOD.replace("{AMOUNT}", "₹1,249.31"), "has_digit"],
    ["an English word left in", GOOD.replace("भुगतान", "payment"), "other_script"],
    ["another language", SAVED.te[PAY_BY]!, "other_script"],
    ["only placeholders", "{DATE} {AMOUNT}", "empty"],
    ["nothing", null, "missing"],
  ])("%s is refused", (_, text, fault) => expect(checkTranslation(PAY_BY, text, "hi")).toBe(fault));
  test("a unit that Mayura repeats is allowed, and not shown twice", () => {
    expect(checkTranslation(EN.rateNow, "ब्याज दर {RATE}% है।", "hi")).toBeNull();
    expect(answerIn("hi", [line("wholePeriodRate", { DATE: "2026-12-30", RATE: { rate: "20", unit: "per_annum" } })]).shown).toMatch(/सालाना 20% है।$/u);
    const saved = { ...SAVED, hi: { ...SAVED.hi, [EN.rateNow]: "ब्याज दर {RATE}% है।", [EN.interest]: "ब्याज {AMOUNT} रुपये है।" } };
    expect(answerIn("hi", [line("rateNow", { RATE: { rate: "16", unit: "per_annum" } }), line("interest", { AMOUNT: 447123 })], saved).shown).toBe("ब्याज दर सालाना 16% है। ब्याज ₹4,471.23 है।");
  });
  test("a paragraph is split only when it has one sentence for each line", () => {
    expect(splitSentences("एक है। दो {DATE} है।", 2)).toEqual(["एक है।", "दो {DATE} है।"]);
    expect(splitSentences("एक है। दो है।", 3)).toBeNull();
  });
});

describe("a broken translation", () => {
  test.each([["a lost placeholder", GOOD.replace("{AMOUNT}", "")], ["a digit", GOOD.replace("{AMOUNT}", "₹9,999.00")], ["none saved", null]])("%s: the whole answer is in English, with our figures, and it is logged", (_, text) => {
    const answer = answerIn("hi", L1(), broken(text));
    expect(answer.lang).toBe("en");
    expect(answer.shown).toBe("The interest so far is ₹4,471.23. The total to pay, with the loan amount and the interest together, is ₹1,24,471.23. If you pay on or before 30 December 2026, you will save ₹1,249.31. If you pay after 30 December 2026, the interest rate is 20% a year for the whole time, starting from the day you took the loan.");
    expect(answer.shown + answer.spoken).not.toMatch(/9,999|\p{Script=Devanagari}/u);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^translation: hi payBy not used \(\w+\), answered in English$/));
    // Another language is not affected.
    expect(answerIn("te", L1(), broken(text)).lang).toBe("te");
  });
  test("the screen says so, and speaks English", () => {
    const kept = SAVED.hi[PAY_BY]!;
    SAVED.hi[PAY_BY] = GOOD.replace("{DATE}", "");
    try {
      const html = renderToStaticMarkup(<LangProvider><OtherAnswer to="hi" lines={L1()} laws={[]} /></LangProvider>);
      expect(html).toContain("மொழிபெயர்ப்பு எங்கள் சரிபார்ப்பில் தேறவில்லை");
      expect(html).toContain('<p lang="en" class="words">The interest so far is ₹4,471.23.');
      expect(html).not.toContain("இயந்திர மொழிபெயர்ப்பு");
    } finally { SAVED.hi[PAY_BY] = kept; }
  });
});

describe("figures", () => {
  const figures = (text: string) => (text.match(/₹[\d,.]*\d|\d+%|\d+/g) ?? []).sort();
  test("every sample's summary has the same figures in each language as in English", () => {
    for (const id of SAMPLES) for (const lang of TRANSLATED) {
      if (id === "T3" && lang === "mr") continue; // past its date: the sentence set aside
      const { lines } = summaryLines(resultOf(id))!;
      const [own, english] = [answerIn(lang, lines), answerIn("hi", lines, { ...SAVED, hi: {} })];
      expect(own.lang, id).toBe(lang);
      expect(figures(own.shown), `${id} ${lang}`).toEqual(figures(english.shown));
      expect(own.shown).toContain("₹");
      expect(own.shown + own.spoken).not.toMatch(/[{}]|undefined|NaN/);
    }
  });
  test("every fact of every sample can be said in each language", () => {
    for (const id of SAMPLES) for (const [name, fact] of Object.entries(factsFor(resultOf(id)))) for (const lang of TRANSLATED) {
      expect(fact.en.length, name).toBeGreaterThan(0);
      expectSaid(lang, fact.en, `${id} ${name} ${lang}`);
    }
  });
  test("Telugu says the year first, so that 30 is not heard as 32", () => {
    const answer = answerIn("te", [line("deadline", { DATE: "2026-12-30" })]);
    expect([answer.shown.includes("30 డిసెంబర్ 2026"), answer.spoken.includes("2026 డిసెంబర్ 30")]).toEqual([true, true]);
  });
  test("one day is one day in English", () => expect(answerIn("hi", [line("onlyDaysLeft", { DAYS: 1 })], { ...SAVED, hi: {} }).shown).toContain("1 day are left"));
});

describe("law rows", () => {
  test("no legal wording is sent for translation", () => {
    const sources = new Set<string>(Object.values(EN));
    for (const row of LAWS) for (const text of [row.quote, row.plain_en, row.short_en]) expect(sources.has(text)).toBe(false);
  });
  test("an answer from the law shows the row as it was written, its source, and one line in the language", () => {
    const { reply } = savedQuestions("T1").find((q) => q.reply?.laws[0] === "act-7-2")!;
    const { lines, laws } = answerFrom(resultOf("T1"), reply!);
    expect(lines).toEqual([]);
    const html = renderToStaticMarkup(<LangProvider><OtherAnswer to="hi" lines={lines} laws={laws} /></LangProvider>);
    expect(html).toContain('<blockquote lang="en">');
    expect(html).toContain("s.7(2)");
    expect(html).toContain(laws[0]!.source_url);
    expect(html).toContain("यह कानूनी पाठ अपनी मूल भाषा में दिखाया गया है।");
    expect(html).not.toContain(laws[0]!.plain_ta);
  });
  test("past the last date, the right to redeem is quoted from the Act, not translated", () => {
    expect(summaryLines(resultOf("T3"))!.law?.id).toBe("act-11-2");
    for (const id of ["L1", "L2", "L3"]) expect(summaryLines(resultOf(id))!.law).toBeNull();
  });
});

describe("answers and samples", () => {
  test("T2's summary names its last date once, in every language", () => {
    const { lines } = summaryLines(resultOf("T2"))!;
    expect(resultSummary(resultOf("T2"), "shown")!.match(/2027/g)).toHaveLength(1);
    expect(resultSummary(resultOf("T2"), "shown")).toMatch(/மீட்டுக்கொள்ளுங்கள். அதன் பிறகு கடை நகையை ஏலம் விடலாம்.$/u);
    for (const lang of TRANSLATED) expect(answerIn(lang, lines).shown.match(/2027/g), lang).toHaveLength(1);
  });
  test("every saved sample question has a translation, so trying one costs nothing", () => {
    for (const id of ["T1", "L1"]) for (const { reply } of savedQuestions(id)) for (const lang of TRANSLATED) {
      const lines = reply ? answerFrom(resultOf(id), reply).lines : notToldLines(resultOf(id).kind);
      if (lines.length > 0) expectSaid(lang, lines, `${id} ${lang}`);
    }
  });
  test("the letter's gold clause is quoted, not translated", () => {
    const { reply } = savedQuestions("L1").at(-1)!;
    const answer = answerIn("kn", answerFrom(resultOf("L1"), reply!).lines);
    expect(answer.shown).toContain("(“The lender may recall the loan earlier if the value of the gold falls below the margin required”)");
    expect(answer.spoken).not.toMatch(/[A-Za-z]/);
  });
  test("each saved voice is for the words on the screen", () => {
    const files = voiceOther.files as Record<string, string>;
    for (const { name, lang, text } of otherTexts()) expect(files[text], `${name} ${lang}`).toBe(`${name}_${lang}.m4a`);
    expect(Object.keys(files)).toHaveLength(otherTexts().length);
    for (const file of Object.values(files)) expect(existsSync(`data/samples/demo/${file}`), file).toBe(true);
  });
  test("the picker is on the result, starts in Tamil and says what is read", () => {
    const html = renderToStaticMarkup(<LangProvider initial="en"><ResultView result={resultOf("L1")} /></LangProvider>);
    expect(html).toContain('lang="ta" aria-pressed="true"');
    for (const name of ["हिन्दी", "తెలుగు", "ಕನ್ನಡ", "മലയാളം", "বাংলা", "मराठी", "ગુજરાતી", "ଓଡ଼ିଆ", "ਪੰਜਾਬੀ"]) expect(html).toContain(name);
    expect(html).toContain("Documents are read in Tamil and English only. Spoken answers are also in Hindi, Telugu and Kannada. The other languages are text only, and a few Marathi answers are in English.");
    expect(renderToStaticMarkup(<LangProvider initial="en"><ResultView result={resultOf("T1")} /></LangProvider>)).toContain("The law shown here is for Tamil Nadu only.");
    expect(renderToStaticMarkup(<LangProvider><AnswerLangProvider initial="te"><AnswerLangPicker /></AnswerLangProvider></LangProvider>)).toContain('lang="te" aria-pressed="true"');
  });
  test("a text-only language shows the answer and says there is no voice; only L1's sample has one", () => {
    const show = (lines: Parameters<typeof OtherAnswer>[0]["lines"], voice?: Record<string, string>) => {
      const answer = <OtherAnswer to="ml" lines={lines} laws={[]} />;
      return renderToStaticMarkup(<LangProvider initial="en">{voice ? <DemoFrame voice={voice}>{answer}</DemoFrame> : answer}</LangProvider>);
    };
    expect(show(L1())).toContain("text only, with no voice");
    expect(show(L1())).toContain("₹4,471.23 ആണ്.");
    expect(show(L1())).not.toContain("Listen");
    expect(show(L1(), voiceOther.files)).toContain("Listen");
    expect(show(summaryLines(resultOf("T1"))!.lines, voiceOther.files)).not.toContain("Listen");
  });
  test("an answer not translated yet is in English and says why, which is not that a check failed", () => {
    const kept = SAVED.gu[EN.askOtherCharges]!;
    delete SAVED.gu[EN.askOtherCharges];
    let html: string;
    try { html = renderToStaticMarkup(<LangProvider initial="en"><OtherAnswer to="gu" lines={[line("askOtherCharges")]} laws={[]} /></LangProvider>); } finally { SAVED.gu[EN.askOtherCharges] = kept; }
    expect(html).toContain(`<p lang="en" class="words">${EN.askOtherCharges}`);
    expect(html).toContain("not translated into this language yet");
    expect(html).not.toContain("failed our check");
  });
  test("a translated answer says it was not checked by a native speaker", () => {
    const html = renderToStaticMarkup(<LangProvider initial="en"><OtherAnswer to="te" lines={L1()} laws={[]} /></LangProvider>);
    expect(html).toContain("Machine translated, not reviewed by a native speaker.");
    expect(html).toContain(SAVED.te[EN.machine]!);
  });
  test("the README says the same", () => {
    const readme = readFileSync("README.md", "utf8");
    for (const said of ["read in Tamil and English only", "Hindi, Telugu and Kannada", "Malayalam, Bengali, Marathi, Gujarati, Odia and Punjabi", "Tamil Nadu only", "not reviewed by a native speaker"]) expect(readme).toContain(said);
  });
});

describe("Sarvam calls", () => {
  let calls: { url: string; body: any }[];
  const reply = (body: unknown) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, body: JSON.parse(String(init.body)) }); return Response.json(body); }));
  beforeEach(() => { calls = []; vi.stubEnv("SARVAM_API_KEY", "test-key"); });
  const say = (body: unknown, who: string) => speak(new Request("http://localhost/", { method: "POST", body: JSON.stringify(body), headers: { "x-real-ip": who } }));

  test("Mayura is asked in formal style, and an empty reply is a failure", async () => {
    reply({ translated_text: "ठीक है।" });
    expect(await translate("Fine.", "hi")).toBe("ठीक है।");
    expect(calls[0]).toMatchObject({ url: "https://api.sarvam.ai/translate", body: { model: "mayura:v1", mode: "formal", source_language_code: "en-IN", target_language_code: "hi-IN" } });
    reply({ translated_text: " " });
    await expect(translate("Fine.", "hi")).rejects.toThrow("no_text");
    reply({ translated_text: "ଠିକ୍ ଅଛି।" });
    await translate("சரி.", "or", "ta");
    expect(calls.at(-1)!.body).toMatchObject({ source_language_code: "ta-IN", target_language_code: "od-IN" });
    await expect(translate("x".repeat(1001), "hi")).rejects.toThrow("too_long");
  });
  test.each([["hi", "ब्याज 4,471 रुपये है।", "ritu_hi_customer"], ["te", "వడ్డీ 4,471 రూపాయలు.", "bindu_te_customer"], ["kn", "ಬಡ್ಡಿ 4,471 ರೂಪಾಯಿ.", "spoorthi_kn_customer"], ["en", "The interest is 4,471 rupees.", "ishita_en_customer"]])("%s is spoken by its own public voice, never the preview one", async (lang, text, speaker) => {
    vi.stubEnv("SARVAM_TTS_MODEL", "made-up-model"); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice");
    reply({ audios: ["AAAA"] });
    const response = await say({ text, lang }, `voice-${lang}`);
    expect([response.status, response.headers.get("X-Voice")]).toEqual([200, "public"]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toMatchObject({ language_code: `${lang}-IN`, speaker, model: "bulbul:v4-flash", enable_preprocessing: true });
  });
  test("text in another script, or an unknown language, is refused before a call", async () => {
    reply({ audios: ["AAAA"] });
    for (const body of [{ text: "Hello", lang: "hi" }, { text: "வட்டி", lang: "te" }, { text: "ब्याज" }, { text: "വായ്പ", lang: "ml" }, { text: "வட்டி 5" }, { text: "x", lang: "toString" }]) expect((await say(body, "refused")).status, JSON.stringify(body)).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
