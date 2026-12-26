/** Paying on another day, and what happens if it is not paid: which questions, the days, the figures and the words. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AnswerView } from "../components/ask_card";
import { LangProvider } from "../components/lang";
import { ResultView } from "../components/result_view";
import { ask } from "../lib/app/ask";
import { askBody } from "../lib/app/ask_body";
import { confirmDraft, draftFromRead } from "../lib/app/draft";
import { savedQuestions } from "../lib/app/demo_questions";
import { daysNamed, laterQuestion } from "../lib/app/later_question";
import { readQuestion } from "../lib/app/question";
import { resultFor, type LetterResult, type Result } from "../lib/app/result";
import { LATER, NOT_TOLD, T } from "../lib/app/strings";
import { factsFor, withoutRepeats } from "../lib/rules/answer";
import { formatDate } from "../lib/rules/dates";
import { formatRupees } from "../lib/rules/interest";
import { laterAnswer, owedOn, rateChanges } from "../lib/rules/later";
import { coversWholePeriod, letterInterest } from "../lib/rules/letter";
import { LEGAL_NOTICE } from "../lib/rules/laws";
import { answerIn, SAVED } from "../lib/rules/translated";
import { resultOf } from "../scripts/ask_check";

const SPEAKABLE = /^[\p{Script=Tamil}\s.,;:!?'"“”‘’()-]+$/u;
const DOCUMENTS = ["T1", "T2", "T3", "T4", "T5", "L1", "L2", "L3"];
/** The two questions asked aloud about L1 on 26 December 2026, as Saaras wrote them. */
const THIS_WEEK = "இன்னைக்கு எவ்ளோ அமௌன்ட் கட்ட வேண்டியது பெண்டிங் இருக்கு? சோ, நான் இந்த வீக்கே வந்து நான் கட்டினேன்னா எனக்கு வந்து ஃபுல்லா க்ளோஸ் ஆயிடுமா?";
const NEXT_YEAR = "நான் இப்போ வந்து வட்டியே கட்டல, நான் நெக்ஸ்ட் இயர் தான் கட்டப் போறேன். ஒரு 2 மந்த்ஸ் கிட்ட என்னால வட்டி கட்ட முடியாது, அசல் என்னால பே பண்ண முடியாது. சோ என்ன ப்ராப்ளம் ஆகும்?";
const on = (id: string, asOf: string, change = {}): Result => {
  const worked = resultFor({ ...resultOf(id).facts, ...change } as Result["facts"], asOf);
  if (!worked.ok) throw new Error(worked.problem);
  return worked.result;
};
/** As read again on 26 December 2026, with its term on not paying and its sentence on which days a rate covers. */
const L1 = (change = {}) => on("L1", "2026-12-26", change) as LetterResult;
/** Straight from the letter rule: principal 1,20,000 from 1 October 2026. */
const owed = (asOf: string) => {
  const { facts } = L1();
  const worked = letterInterest({ ...facts, loanDate: facts.startDate, asOf });
  if (!worked.ok) throw new Error(worked.problem);
  return { interest: formatRupees(worked.interestPaise), total: formatRupees(worked.totalPaise) };
};
const paid = (asOf: string) => `${formatDate(asOf, "ta")} அன்று கட்டினால் வட்டி ${owed(asOf).interest}, மொத்தம் ${owed(asOf).total}.`;
const WHOLE = (from: string, rate: string) => `${from}-க்குப் பிறகு கட்டினால், கடன் எடுத்த நாளிலிருந்தே முழுக் காலத்துக்கும் ஆண்டுக்கு ${rate}% வட்டி.`;
const CLAUSE = "If the loan and interest are not paid by the maturity date, the lender may auction the ornaments after giving notice to the borrower at the address above.";
beforeEach(() => { vi.spyOn(console, "info").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the two questions asked aloud about L1 on 26 December 2026", () => {
  test("paying this week: today, this week, whether it closes, the last day of the rate, and the next rate", () => {
    const { shown, spoken, laws } = laterQuestion(THIS_WEEK, L1())!;
    expect(shown).toBe([
      `இன்று மொத்தம் கட்ட வேண்டியது ${owed("2026-12-26").total}.`, paid("2026-12-27"), LATER.closes.ta, paid("2026-12-30"), WHOLE("30 டிசம்பர் 2026", "20"),
    ].join(" "));
    // 120000 x 16% x 86 / 365 = 4523.835, x 87 = 4576.438, x 90 = 4734.246
    for (const figure of ["₹1,24,523.84", "₹1,24,576.44", "₹1,24,734.25"]) expect(shown).toContain(figure);
    expect(spoken).toMatch(SPEAKABLE);
    expect(laws).toEqual([]);
  });
  test("not paying for two months, until next year: what grows, the next rate, both amounts, the end, and what the letter says of it", () => {
    const say = (change: object) => laterQuestion(NEXT_YEAR, L1(change))!;
    const start = [LATER.grows.ta, WHOLE("30 டிசம்பர் 2026", "20"), paid("2027-02-26"), paid("2026-12-30"), "கடன் காலம் 1 அக்டோபர் 2027 அன்று முடியும்."].join(" ");
    expect(start).toContain("₹1,29,731.51"); // 120000 x 20% x 148 / 365 = 9731.507
    expect(say({ defaultClause: null }).shown).toBe(`${start} ${LATER.notSaid.ta}`);
    expect(say({ defaultClause: undefined }).shown).toBe(`${start} ${LATER.seeTerms.ta}`); // such a reading was made before the term was asked for
    const quoted = say({}); // what Sarvam read
    expect(L1().facts.defaultClause).toBe(CLAUSE);
    expect(quoted.shown).toBe(`${start} கட்டாவிட்டால் என்ன என்று உங்கள் கடிதம் சொல்கிறது: அறிவிப்பு கொடுத்த பிறகு நகையை ஏலம் விடலாம் (“${CLAUSE.slice(0, -1)}”).`);
    for (const { spoken, laws } of [say({ defaultClause: null }), say({ defaultClause: undefined }), quoted]) {
      expect(spoken).toMatch(SPEAKABLE);
      expect(laws).toEqual([]);
    }
  });
  test("are answered on the phone, and nothing is sent", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    for (const q of [THIS_WEEK, NEXT_YEAR]) expect(await ask(askBody(q, L1()), L1(), "a1b2c3")).toEqual(laterQuestion(q, L1()));
    expect(send).not.toHaveBeenCalled();
  });
});

describe("the days a question names, on Saturday 26 December 2026", () => {
  test.each<[string, string[]]>([
    ["இந்த வீக் கட்டினா", ["2026-12-27"]], ["இந்த வாரம் கட்டினா", ["2026-12-27"]], ["indha vaaram kattina", ["2026-12-27"]], ["if I pay this week", ["2026-12-27"]],
    ["நெக்ஸ்ட் வீக் கட்டினா", ["2027-01-02"]], ["அடுத்த மாசம் கட்டினா", ["2027-01-26"]], ["naan adutha maasam kattina evlo", ["2027-01-26"]], ["நெக்ஸ்ட் மந்த் கட்டினா", ["2027-01-26"]],
    ["நெக்ஸ்ட் இயர் கட்டினா", ["2027-01-01", "2027-12-31"]], ["if I pay next year", ["2027-01-01", "2027-12-31"]], ["2027ல கட்டினா", ["2027-01-01", "2027-12-31"]],
    ["2 மந்த்ஸ் கட்டலைன்னா", ["2027-02-26"]], ["ரெண்டு மாசம் கழிச்சு கட்டினா", ["2027-02-26"]], ["மூணு மாசத்துக்கு அப்புறம்", ["2027-03-26"]], ["if I don't pay for three months", ["2027-03-26"]],
    ["ஒன்றரை மாசம் கழிச்சு", ["2027-02-10"]], ["ஒரு வருஷம் கழிச்சு", ["2027-12-26"]], ["10 நாள் கழிச்சு", ["2027-01-05"]], ["நாளைக்கு கட்டினா", ["2026-12-27"]],
    ["05/01/2027 அன்னைக்கு", ["2027-01-05"]], ["ஜனவரி 15 கட்டினா", ["2027-01-15"]], ["15 ஜனவரி அன்னைக்கு", ["2027-01-15"]], ["till March 31, 2027 I can't pay", ["2027-03-31"]],
    ["5ம் தேதி கட்டினா", ["2027-01-05"]], ["28ஆம் தேதி கட்டினா", ["2026-12-28"]], ["மார்ச்சில கட்டினா", ["2027-03-31"]], ["அடுத்த வருஷம் மார்ச் மாசம்", ["2027-03-31"]], ["டிசம்பரில் கட்டினா", ["2026-12-31"]],
    ["இந்த வாரம் இல்லனா அடுத்த மாசம் கட்டினா", ["2026-12-27", "2027-01-26"]],
    ["2 மாசமா வட்டி கட்டல", []], ["6 மாசத்துக்கு முன்னாடி எடுத்தேன்", []], ["லோன் வாங்கி 3 மாசம் ஆச்சு", []],
  ])("%s", (q, days) => expect(daysNamed(q, "2026-12-26")).toEqual(days));
  test("a day that is not on the calendar, has gone by or is far away is not guessed at", () => {
    for (const q of ["31/02/2027 அன்னைக்கு கட்டினா", "01/12/2026 அன்னைக்கு கட்டினா", "50 வருஷம் கழிச்சு கட்டினா"]) expect(daysNamed(q, "2026-12-26"), q).toBeNull();
  });
});

describe("which questions", () => {
  test.each(["கட்டலைன்னா என்ன ஆகும்?", "கட்டாம விட்டா என்ன ஆகும்?", "வட்டி கட்ட முடியல, என்ன பிரச்சனை வரும்?", "What happens if I don't pay?", "3 மாசமா கட்டல, நகையை ஏலம் விடுவாங்களா?"])("not paying is never \"the letter does not say\": %s", (q) => {
    for (const id of DOCUMENTS) expect(laterQuestion(q, resultOf(id))?.shown, id).toMatch(/கூடு|ஆகும்|உயரும்|முழுக் காலத்துக்கும்/u);
  });
  test.each([
    "இன்னைக்கு மொத்தம் எவ்வளவு கட்டணும்?", "இந்த மாச வட்டி எவ்வளவு கட்டணும்?", "3 மாச வட்டி எவ்வளவு கட்டணும்?", "வட்டி மட்டும் அடுத்த மாசம் கட்டினா போதுமா?", "அடுத்த மாசம் ₹5000 கட்டினா?", "அடுத்த மாசம் பாதி கட்டினா?",
    "இந்த வாரம் கட்டினா எவ்வளவு மிச்சம்?", "தங்கம் விலை குறைஞ்சா என்ன ஆகும்?", "ஒரு நாளைக்கு எவ்வளவு கட்டணும்?", "போன மாசம் கட்டிட்டேன்", "அடுத்த மாசம் தங்கம் விலை என்ன?", "செயலாக்கக் கட்டணம் எவ்வளவு?", "90 நாளுக்குள்ள கட்டினா வட்டி எவ்வளவு?", "அடுத்த மாசம் 18%னா எவ்வளவு கட்டணும்?",
  ])("left to the usual answer: %s", (q) => expect(laterQuestion(q, L1())).toBeUndefined());
  test("a saved example is not taken over, another loan is refused, and a relative's paper is named first", () => {
    for (const id of ["T1", "L1"]) for (const { ta } of savedQuestions(id)) expect(laterQuestion(ta, resultOf(id)), ta).toBeUndefined();
    expect(laterQuestion("என் தம்பி லோனை அடுத்த மாசம் கட்டினா எவ்வளவு?", L1())).toBeNull();
    expect(laterQuestion("அம்மாவோட சீட்டை அடுத்த மாசம் கட்டினா எவ்வளவு?", resultOf("T1"))!.shown).toMatch(/^இந்தத் திரையில் உள்ள சீட்டின்படி, /u);
  });
});

describe("the figures", () => {
  test("every rate on the way is named, and the end of the loan when it comes first", () => {
    expect(rateChanges(L1()).map((c) => [c.starts, c.rate.rate, c.dearer])).toEqual([["2026-12-31", "20", true], ["2027-03-31", "24", true]]);
    const { shown } = laterQuestion("ஒரு வருஷம் கழிச்சு கட்டினா எவ்வளவு?", L1())!;
    expect(shown.startsWith(paid("2027-12-26"))).toBe(true);
    for (const part of [WHOLE("30 டிசம்பர் 2026", "20"), WHOLE("30 மார்ச் 2027", "24"), "கடன் காலம் 1 அக்டோபர் 2027 அன்று முடியும்"]) expect(shown).toContain(part);
    expect(laterQuestion("அடுத்த மாசம் கட்டினா எவ்வளவு?", L1())!.shown).not.toMatch(/24%|கடன் காலம்/u);
  });
  test("no rate is made up for a day past the letter's table", () => {
    const result = L1({ slabs: [{ withinDays: 100, rate: "12", unit: "per_annum" }] });
    expect(owedOn(result, "2027-02-26")).toBeNull();
    expect(laterQuestion("2 மாசம் கழிச்சு கட்டினா எவ்வளவு?", result)!.shown).toBe("26 பிப்ரவரி 2027 அன்றைக்கான வட்டி விகிதம் கடிதத்தில் இல்லை.");
  });
  test("a ticket: the last date comes first with the law on auctions and notice, and only on a ticket", () => {
    const { shown, laws, spoken } = laterQuestion("2 மாசம் கட்டலைன்னா என்ன ஆகும்?", resultOf("T2"))!;
    expect(shown).toBe("9 ஜனவரி 2027-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம். 25 பிப்ரவரி 2027 அன்று கட்டினால் வட்டி ₹4,580.30, மொத்தம் ₹33,080.30.");
    expect(laws.map((l) => l.id)).toEqual(["act-12-1", "rule-12-7-v"]);
    expect(spoken.endsWith(LEGAL_NOTICE.ta)).toBe(true);
    expect(laterQuestion("கட்டலைன்னா என்ன ஆகும்?", resultOf("T3"))!.laws.map((l) => l.id)).toEqual(["act-11-2", "rule-12-7-v"]);
    expect(laterQuestion("அடுத்த வாரம் கட்டினா எவ்வளவு?", resultOf("T1"))!.laws).toEqual([]);
  });
  test("how much more, when that is asked", () => expect(laterQuestion("இன்னும் ஒரு மாசம் கழிச்சு கட்டினா வட்டி எவ்வளவு கூடும்?", resultOf("T5"))!.shown).toContain("இது இன்றைவிட ₹569.63 அதிகம்."));
  test("no amount or rate is said twice, and every answer can be spoken, for every document, day and way of asking", () => {
    const cases = DOCUMENTS.map(resultOf).concat(L1(), L1({ defaultClause: null, slabRule: null }), on("L1", "2026-12-30"), on("L1", "2027-10-05"), on("T1", "2027-01-17"), on("T2", "2027-01-09"));
    for (const result of cases) for (const names of ["", "இந்த வாரம்", "நாளைக்கு", "அடுத்த மாசம்", "2 மாசம்", "அடுத்த வருஷம்", "5 வருஷம்"]) for (const unpaid of [true, false]) for (const extra of [true, false]) {
      const dates = daysNamed(names, result.asOf)!;
      if (!unpaid && dates.length === 0) continue;
      const { shown, spoken, lines } = laterAnswer(result, { dates, unpaid, today: extra, closes: extra, more: extra });
      const figures = shown.match(/₹[\d,]+\.\d\d|[\d.]+%/gu) ?? [];
      expect(new Set(figures).size, `${result.asOf} ${names} ${unpaid}: ${shown}`).toBe(figures.length);
      expect(shown).not.toMatch(/[{}]|undefined/);
      expect(spoken).toMatch(SPEAKABLE);
      expect(spoken.length).toBeLessThan(1800);
      const english = answerIn("hi", lines, { ...SAVED, hi: {} }).shown;
      expect([...new Set(english.match(/₹[\d,]+\.\d\d/g) ?? [])].sort()).toEqual([...new Set(shown.match(/₹[\d,]+\.\d\d/g) ?? [])].sort());
    }
  });
  test("a chosen fact that another one already says is dropped", () => {
    const facts = factsFor(L1());
    expect(withoutRepeats(facts, ["TOTAL", "INTEREST_OR_TOTAL"])).toEqual(["INTEREST_OR_TOTAL"]);
    expect(withoutRepeats(facts, ["INTEREST", "TOTAL"])).toEqual(["INTEREST", "TOTAL"]);
    expect(withoutRepeats(facts, ["TOTAL"])).toEqual(["TOTAL"]);
  });
});

describe("which days the higher rate covers", () => {
  const next = (slabRule: string | null | undefined) => laterQuestion("அடுத்த மாசம் கட்டினா எவ்வளவு?", L1({ slabRule }))!;
  const PLAIN = "31 டிசம்பர் 2026 முதல் வட்டி விகிதம் ஆண்டுக்கு 20% ஆக உயரும்.";
  test("L1's own sentence says the whole period, and the answer says so in Tamil and English", () => {
    expect(L1().facts.slabRule).toBe("Rate of interest is 24% p.a. However, a lower rate applies to the whole period if interest is paid within the periods below:");
    const { shown, spoken, lines } = next(L1().facts.slabRule);
    expect(shown).toContain(WHOLE("30 டிசம்பர் 2026", "20"));
    expect(shown).not.toContain(PLAIN);
    expect(spoken).toMatch(SPEAKABLE);
    expect(answerIn("hi", lines, { ...SAVED, hi: {} }).shown).toContain("If you pay after 30 December 2026, the interest rate is 20% a year for the whole time, starting from the day you took the loan.");
    for (const lang of ["hi", "te", "kn"] as const) expect(answerIn(lang, lines)).toMatchObject({ lang, fellBack: null });
  });
  test.each([
    "The rate for the whole period is decided by the slab in which interest is paid; if interest is not paid within a slab, the next higher slab applies from the date of loan.",
    "கீழ்க்கண்ட காலத்துக்குள் வட்டி செலுத்தினால், முழுக் காலத்துக்கும் குறைந்த விகிதம்", "குறிப்பிட்ட காலத்துக்குள் செலுத்தாவிட்டால், கடன் தேதியிலிருந்தே அடுத்த உயர் விகிதம் பொருந்தும்.",
  ])("the whole period: %s", (rule) => expect(coversWholePeriod(rule)).toBe(true));
  test.each([
    "The higher rate applies only to the days after the slab ends.", "The higher rate shall not apply to the whole period.", "The new rate is charged for the remaining period only and not from the date of loan.",
    "The increased rate is charged for days beyond 90 days.", "Interest is simple interest charged per day.", null, undefined,
  ])("only new days, or it does not say, keeps the plain wording: %s", (rule) => {
    expect(coversWholePeriod(rule)).toBe(false);
    expect(next(rule).shown).toContain(PLAIN);
  });
  test("the card for the next slab says it in the app's language", () => {
    const card = (initial: "ta" | "en", change = {}) => renderToStaticMarkup(<LangProvider initial={initial}><ResultView result={L1(change)} /></LangProvider>);
    expect(card("ta")).toContain(WHOLE("30 டிசம்பர் 2026", "20"));
    expect(card("en")).toContain("If you pay after 30 December 2026, the rate is 20% per year for the whole period, from the day you took the loan.");
    expect(card("en", { slabRule: null })).not.toContain("for the whole period");
  });
});

describe("the letter's own term on not paying", () => {
  const letter = (extra: object) => {
    const read = (value: string | null) => ({ value, source_text: value });
    const draft = draftFromRead("gold_loan_letter", {
      lender: read("X"), loan_no: read("1"), loan_date: read("01/10/2026"), principal: read("1,20,000"), processing_fee: read("0"), period: read("12 months"), gold_price_clause: read(null),
      rate_slabs: [{ day_limit: read("90 days"), rate_number: read("16"), rate_unit: read("p.a.") }], ...extra,
    } as never);
    const confirmed = confirmDraft(draft, "2026-12-25");
    if (!confirmed.ok) throw new Error("not confirmed");
    return confirmed.facts as LetterResult["facts"];
  };
  test("never looked for, not there, and there are three different things", () => {
    expect("defaultClause" in letter({})).toBe(false);
    expect(letter({ default_clause: { value: null, source_text: null } }).defaultClause).toBeNull();
    expect(letter({ default_clause: { value: CLAUSE, source_text: CLAUSE } }).defaultClause).toBe(CLAUSE);
  });
  test("is not sent with a question", () => {
    const sent = JSON.stringify(askBody("மொத்தம்?", L1({ defaultClause: CLAUSE })));
    expect(sent).not.toMatch(/auction|defaultClause|whole period|slabRule/);
    expect(readQuestion(JSON.parse(sent))).not.toBeNull();
  });
  test("words it does not know are quoted, with no meaning given to them", () => {
    for (const odd of ["The lender may not auction the jewel.", "Penal interest applies after the due date."]) {
      const { shown, spoken } = laterQuestion("கட்டலைன்னா என்ன ஆகும்?", L1({ defaultClause: odd }))!;
      expect(shown).toContain(`சொல்கிறது: “${odd.slice(0, -1)}”.`);
      expect(spoken).toContain(LATER.readIt.ta);
    }
  });
});

test("inside a Tamil answer, the refusal and the law are in Tamil when the app is in English", () => {
  const html = (answer: Parameters<typeof AnswerView>[0]["answer"], kind: Result["kind"]) => renderToStaticMarkup(<LangProvider initial="en"><AnswerView kind={kind} answer={answer} /></LangProvider>);
  const refusal = html(null, "gold_loan_letter");
  for (const line of [NOT_TOLD.gold_loan_letter, T.askCan]) {
    expect(refusal).toContain(line.ta);
    expect(refusal).not.toContain(line.en.replace("'", "&#x27;"));
  }
  const answer = laterQuestion("கட்டலைன்னா என்ன ஆகும்?", resultOf("T2"))!;
  const page = html(answer, "pawn_ticket");
  expect(page).toContain(answer.laws[0]!.plain_ta);
  expect(page).not.toContain(answer.laws[0]!.plain_en);
});
