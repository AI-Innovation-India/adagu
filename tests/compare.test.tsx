/** Comparing with a rate quoted elsewhere: the arithmetic, the limits, the question rule and the card. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Sentences } from "../components/answer_lang";
import { LangProvider } from "../components/lang";
import { ResultView } from "../components/result_view";
import { DemoFrame, SiteProvider } from "../components/site";
import { ask } from "../lib/app/ask";
import { askBody } from "../lib/app/ask_body";
import { compareQuestion } from "../lib/app/compare_question";
import { exampleRate, savedQuestions } from "../lib/app/demo_questions";
import { resultFor, type Result } from "../lib/app/result";
import { COMPARE } from "../lib/app/strings";
import { compareRate, comparisonAnswer, quotedRate } from "../lib/rules/compare";
import { EN } from "../lib/rules/lines_en";
import { answerIn, SAVED } from "../lib/rules/translated";
import { resultOf } from "../scripts/ask_check";
import { QUESTIONS } from "../scripts/ask_questions";

const [L3, T1] = [resultOf("L3"), resultOf("T1")];
const SPEAKABLE = /^[\p{Script=Tamil}\s.,;:!?'"“”‘’()-]+$/u; // as in /api/speak
const at = (result: Result, asOf: string, change = {}) => {
  const worked = resultFor({ ...result.facts, ...change } as Result["facts"], asOf);
  if (!worked.ok) throw new Error(worked.problem);
  return worked.result;
};

describe("the figures", () => {
  test("L3 at 9% a year: from now on, and for its 314 days", () => {
    // From now on: 2,40,000 x 26% / 12 = 5,200, and x 9% / 12 = 1,800
    expect(compareRate(L3, quotedRate("9", "per_annum")!)).toEqual({
      quote: { rate: "9", unit: "per_annum" }, monthHerePaise: 520000, monthTherePaise: 180000, monthDifferencePaise: 340000,
      days: 314, therePaise: 1858192, herePaise: 5368110, differencePaise: 3509918,
    });
  });
  test("T1 at 1% a month: from now on, and by the month as the ticket counts, 5 months", () => {
    expect(compareRate(T1, quotedRate("1", "per_month")!)).toMatchObject({
      monthHerePaise: 56250, monthTherePaise: 45000, monthDifferencePaise: 11250, days: 130, herePaise: 281250, therePaise: 225000, differencePaise: 56250,
    });
  });
  test("a document's own rate differs by nothing, however it counts", () => {
    for (const id of ["T1", "T2", "T3", "T4", "T5", "L1", "L2", "L3"]) {
      const result = resultOf(id);
      const { rate, unit } = result.kind === "pawn_ticket" ? result.facts : result.facts.slabs[result.interest.slabIndex]!;
      expect(compareRate(result, { rate, unit }), id).toMatchObject({ monthDifferencePaise: 0, differencePaise: 0 });
    }
  });
  test("1% a month and 12% a year give the same figures on every sample", () => {
    for (const id of ["T1", "T2", "T3", "T4", "T5", "L1", "L2", "L3"]) {
      const [month, year] = [compareRate(resultOf(id), quotedRate("1", "per_month")!)!, compareRate(resultOf(id), quotedRate("12", "per_annum")!)!];
      expect({ ...month, quote: null }, id).toEqual({ ...year, quote: null });
    }
  });
  test("a dearer rate gives a difference below zero, and the day of the loan has nothing so far", () => {
    const dearer = compareRate(T1, quotedRate("4", "per_month")!);
    expect([dearer.monthDifferencePaise, dearer.differencePaise]).toEqual([-123750, -618750]);
    expect(comparisonAnswer(T1, dearer.quote).shown).toContain("இனி மாதத்துக்கு ₹1,237.50 அதிகம்.");
    const first = comparisonAnswer(at(L3, L3.facts.startDate), { rate: "9", unit: "per_annum" });
    expect(first.shown).not.toContain("இதுவரை");
  });
});

describe("which rates are taken", () => {
  test.each([["0.1", "per_annum"], ["60", "per_annum"], ["5", "per_month"], ["0.0084", "per_month"], ["9%", "per_annum"], [" 9.50 ", "per_annum"], [".5", "per_month"], ["௯", "per_annum"]] as const)("%s %s", (text, unit) => expect(quotedRate(text, unit)).not.toBeNull());
  test.each([["0", "per_annum"], ["75", "per_annum"], ["0", "per_month"], ["75", "per_month"], ["0.09", "per_annum"], ["60.0001", "per_annum"], ["5.01", "per_month"], ["0.0083", "per_month"],
    ["-9", "per_annum"], ["9,5", "per_annum"], ["9 10", "per_annum"], ["nine", "per_annum"], [".", "per_annum"], ["", "per_annum"], ["1e1", "per_annum"], ["9.12345", "per_annum"]] as const)("not %s %s", (text, unit) => expect(quotedRate(text, unit)).toBeNull());
  test("is kept as plain decimal text", () => expect([quotedRate("09.50%", "per_annum"), quotedRate(".5", "per_month")]).toEqual([{ rate: "9.5", unit: "per_annum" }, { rate: "0.5", unit: "per_month" }]));
});

describe("a question about a rate", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const nine = comparisonAnswer(L3, { rate: "9", unit: "per_annum" });

  test.each(["bank-la 9% na evvalavu?", "பேங்க்ல 9%னா எவ்வளவு?", "வங்கியில் 9 சதவீதம் என்றால் எவ்வளவு?", "பேங்க்ல ஒன்பது சதவீதம்னா எவ்வளவு?", "பேங்க்ல ஒம்பது பர்சன்ட் வட்டி, எவ்வளவு மிச்சம்?",
    "வேற கடையில 9% வருஷத்துக்கு, எவ்வளவு குறையும்?", "How much would it be at a bank at 9% per year?", "What if it is 9%?", "Another lender charges 9 percent a year. How much less is that?", "வேற இடத்துல நகைக்கு 9% வட்டி, எவ்வளவு?"])("%s", (question) => {
    expect(compareQuestion(question, L3)).toEqual(nine);
  });
  test("says the code's figures and what is left out, aloud too", () => {
    for (const part of ["₹18,581.92", "₹53,681.10", COMPARE.leavesOut.ta, COMPARE.askLender.ta, COMPARE.owedStays.ta]) expect(nine.shown).toContain(part);
    expect(nine.shown.startsWith("அங்கே மாற்றினால் இனி மாதத்துக்கு ₹3,400.00 குறைவு. ")).toBe(true);
    expect(nine.shown.split(/(?<=\.)\s/).slice(1, 2)).toEqual(["இது ஆண்டுக்கு 9% வட்டியில், கட்டணங்கள் சேர்க்காமல்."]);
    expect(nine.shown.match(/₹/g)).toHaveLength(3);
    expect(nine.spoken).toMatch(SPEAKABLE);
    expect(nine.spoken).toContain("ஆண்டுக்கு ஒன்பது சதவீதம்");
    const month = compareQuestion("வேற கடையில மாசத்துக்கு 1.5%னா எவ்வளவு?", T1)!;
    expect(month.shown).toContain("மாதத்துக்கு 1.5%");
    expect(month.shown).not.toContain("நாள்");
    expect(month.spoken).toMatch(SPEAKABLE);
  });
  test("asks which when the rate could be monthly or yearly, and gives no figure", () => {
    const answer = compareQuestion("பேங்க்ல 2%னா எவ்வளவு?", T1)!;
    expect(answer.shown).toBe(COMPARE.whichUnit.ta);
    expect(answer.spoken).toMatch(SPEAKABLE);
  });
  test.each(["பேங்க்ல 0%னா எவ்வளவு?", "பேங்க்ல 75%னா எவ்வளவு?", "வேற கடையில மாசத்துக்கு 9%னா எவ்வளவு?"])("no figure for %s", (question) => {
    const answer = compareQuestion(question, L3)!;
    expect(answer.shown).toBe(COMPARE.badRateSaid.ta);
    expect(answer.spoken).toMatch(SPEAKABLE);
  });
  test("a relative's ticket is taken as the one on screen and says so; another loan is refused", () => {
    expect(compareQuestion("அம்மாவோட சீட்டுக்கு பேங்க்ல 9%னா எவ்வளவு?", T1)!.shown).toMatch(/^இந்த.*, அங்கே மாற்றினால்/u);
    expect(compareQuestion("என் தம்பி லோனுக்கு பேங்க்ல 9%னா எவ்வளவு?", L3)).toBeNull();
    expect(compareQuestion("என்னோட ரெண்டாவது சீட்டுக்கு 9%னா எவ்வளவு?", T1)).toBeNull();
  });
  test.each(["என் வட்டி 16% தானா?", "பேங்க் வட்டி எவ்வளவு?", "சட்டப்படி 12%னா அதிகபட்சம் எவ்வளவு?", "அடுத்த மாசம் 18%னா எவ்வளவு?", "பேங்க்ல 9%னா 6 மாசத்துக்கு எவ்வளவு?", "பேங்க்ல ₹50000 கடனுக்கு 9%னா எவ்வளவு?", "பேங்க்ல 9-12%னா எவ்வளவு?", "18% கட்டினா எவ்வளவு?"])("left to the usual answer: %s", (question) => {
    expect(compareQuestion(question, L3)).toBeUndefined();
  });
  test("none of the twenty test questions or the saved ones is answered this way", () => {
    for (const { ta, document } of QUESTIONS) expect(compareQuestion(ta, resultOf(document)), ta).toBeUndefined();
    for (const id of ["T1", "L1"]) for (const { ta } of savedQuestions(id)) expect(compareQuestion(ta, resultOf(id)), ta).toBeUndefined();
  });
  test("is answered on the phone, and nothing is sent", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    expect(await ask(askBody("bank-la 9% na evvalavu?", L3), L3, "a1b2c3")).toEqual(nine);
    expect(send).not.toHaveBeenCalled();
  });
  test("is translated, with every figure in place", () => {
    for (const lang of ["hi", "te", "kn"] as const) {
      const text = answerIn(lang, nine.lines);
      expect(text).toMatchObject({ lang, fellBack: null });
      for (const figure of ["₹3,400.00", "9%", "₹18,581.92", "₹53,681.10"]) expect(text.shown, lang).toContain(figure);
    }
  });
  test("in every language the interest already owed stays the same: it once said the opposite in Telugu", () => {
    expect(SAVED.te[EN.compareOwedStays]).toMatch(/అలాగే ఉంటుంది\.$/u);
    for (const lang of ["hi", "te", "kn"] as const) expect(SAVED[lang][EN.compareOwedStays]).not.toMatch(/తగ్గుతుంది|कम होगा|ಕಡಿಮೆಯಾಗುತ್ತದೆ/u);
  });
  test("a lost amount or an added digit makes the whole answer English", () => {
    for (const [broken, fault] of [[SAVED.hi[EN.compareLess]!.replace("{AMOUNT}", ""), "lost_placeholder"], [`${SAVED.hi[EN.compareLess]} 9`, "has_digit"]]) {
      expect(answerIn("hi", nine.lines, { ...SAVED, hi: { ...SAVED.hi, [EN.compareLess]: broken! } })).toMatchObject({ lang: "en", fellBack: `compareLess: ${fault}` });
    }
  });
  test("only the first two sentences are the large ones", () => {
    const html = renderToStaticMarkup(<Sentences text={nine.shown} />);
    expect(html).toMatch(/^அங்கே மாற்றினால்[^<]*சேர்க்காமல்\. <span class="rest">இதுவரை[^<]*கேளுங்கள்\.<\/span>$/u);
    expect(renderToStaticMarkup(<Sentences text="ஒன்று ₹4,471.23. இரண்டு." />)).toBe("ஒன்று ₹4,471.23. இரண்டு.");
  });
});

describe("the card", () => {
  const screen = (id: string, demo: boolean, lang: "ta" | "en" = "ta") => {
    const view = <ResultView result={resultOf(id)} example={demo ? exampleRate(id) : undefined} />;
    return renderToStaticMarkup(<LangProvider initial={lang}><SiteProvider demoOnly={false}>{demo ? <DemoFrame voice={{}}>{view}</DemoFrame> : view}</SiteProvider></LangProvider>);
  };
  test("is on every result, empty, with no unit chosen", () => {
    for (const id of ["T1", "T3", "L1", "L3"]) {
      const card = screen(id, false).match(/<section class="compare">.*?<\/section>/s)![0];
      expect(card).toContain('value=""');
      expect(card).not.toMatch(/checked|₹|உதாரணம்/u);
    }
  });
  test("only sample L3 has the example, labelled as one", () => {
    expect(screen("L3", true)).toContain("உதாரணம்: 9% ஆண்டுக்கு");
    expect(screen("L3", true, "en")).toContain("Example: 9% per year");
    for (const id of ["T1", "T2", "T3", "T4", "T5", "L1", "L2"]) expect(exampleRate(id), id).toBeUndefined();
  });
  test("names no bank, stores nothing and sends nothing", () => {
    for (const file of ["components/compare_card.tsx", "lib/rules/compare.ts", "lib/app/compare_question.ts"]) expect(readFileSync(file, "utf8"), file).not.toMatch(/fetch\(|localStorage|indexedDB|console\.|saveTicket/);
  });
});
