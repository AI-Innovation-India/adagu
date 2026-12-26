/**
 * Which days a slab's rate covers: the letter's own sentence decides, and an unclear one gives no later amount.
 * The letter here is made up. Principal 73,000, so 1% a year is 730 / 365 = exactly 2 rupees a day:
 * 12% up to day 90 is 24 a day, 18% up to day 180 is 36 a day, 24% after that is 48 a day. Taken 1 September 2026.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LangProvider } from "../components/lang";
import { ResultView } from "../components/result_view";
import { TicketCard } from "../components/ticket_card";
import { askBody } from "../lib/app/ask_body";
import { byRule } from "../lib/app/by_rule";
import { compareQuestion } from "../lib/app/compare_question";
import type { ConfirmedLetter } from "../lib/app/draft";
import { laterQuestion } from "../lib/app/later_question";
import { readQuestion } from "../lib/app/question";
import { resultFor, type LetterResult } from "../lib/app/result";
import { checkAnswer, factsFor } from "../lib/rules/answer";
import { cardSpeech, checkSentences, resultSummary, summaryLines, templateSentences } from "../lib/rules/explanation";
import { rateChanges } from "../lib/rules/later";
import { letterInterest, nextMonth, slabBasisOf, type LetterInput } from "../lib/rules/letter";
import { UNCLEAR } from "../lib/rules/templates_ta";
import { answerIn, SAVED } from "../lib/rules/translated";
import { resultOf } from "../scripts/ask_check";

const NEW_DAYS = "The higher rate applies only to the days after each slab ends. The days before that stay at the earlier rate.";
const letter = (slabRule: string | null | undefined, asOf = "2026-12-25", change: Partial<ConfirmedLetter> = {}): LetterResult => {
  const facts: ConfirmedLetter = {
    kind: "gold_loan_letter", name: "Made-up Finance", number: "TEST/1", startDate: "2026-09-01", principalPaise: 73_000_00, processingFeePaise: 0,
    period: { n: 12, unit: "month" }, goldPriceClause: null, defaultClause: null, slabRule, slabBasis: slabBasisOf(slabRule),
    slabs: [{ withinDays: 90, rate: "12", unit: "per_annum" }, { withinDays: 180, rate: "18", unit: "per_annum" }, { withinDays: null, rate: "24", unit: "per_annum" }], ...change,
  };
  const worked = resultFor(facts, asOf);
  if (!worked.ok || worked.result.kind !== "gold_loan_letter") throw new Error("not worked out");
  return worked.result;
};
const AT_ONE_RATE = "All the days are counted at this one rate.";
const page = (result: LetterResult, lang: "ta" | "en" = "en") => renderToStaticMarkup(<LangProvider initial={lang}><ResultView result={result} /></LangProvider>);

describe("a letter whose higher rate is for new days only, worked by hand", () => {
  test.each([
    ["2026-09-01", 0, 0], //            the loan date
    ["2026-11-30", 90, 2160_00], //     90 x 24
    ["2026-12-01", 91, 2196_00], //     2160 + 1 x 36
    ["2026-12-25", 115, 3060_00], //    2160 + 25 x 36
    ["2027-02-28", 180, 5400_00], //    2160 + 90 x 36
    ["2027-03-01", 181, 5448_00], //    5400 + 1 x 48
    ["2027-03-31", 211, 6888_00], //    5400 + 31 x 48
  ])("on %s, day %i", (asOf, days, paise) => {
    expect(letter(NEW_DAYS, asOf).interest).toMatchObject({ basis: "new_days", daysElapsed: days, interestPaise: paise, totalPaise: 73_000_00 + paise });
  });
  test("the same letter with whole-period slabs: one rate for every day", () => {
    const whole = (asOf: string) => letter("The rate of the slab in which it is paid applies to the whole period.", asOf).interest;
    expect(whole("2026-11-30").interestPaise).toBe(2160_00); // 90 x 24
    expect(whole("2026-12-01").interestPaise).toBe(3276_00); // 91 x 36
    expect(whole("2026-12-25").interestPaise).toBe(4140_00); // 115 x 36
    expect(whole("2027-03-31").interestPaise).toBe(10128_00); // 211 x 48
  });
  test("the days are split between the slabs, and nothing jumps when a new one starts", () => {
    const { interest, step } = letter(NEW_DAYS);
    expect(interest.parts).toEqual([{ slabIndex: 0, days: 90 }, { slabIndex: 1, days: 25 }]);
    expect(interest.next).toMatchObject({ starts: "2027-03-01", payBy: "2027-02-28", interestIfPaidByPaise: 5400_00, interestFromStartPaise: 5448_00, savingPaise: null });
    expect(step).toEqual({ kind: "daily", perDayPaise: 36_00, per30DaysPaise: 1080_00 });
    expect(letter(NEW_DAYS, "2027-02-10").step).toBeNull(); // the next 30 days are not all at one rate
  });
  test("a sum over two slabs is rounded once", () => {
    // 1,00,000: 12% x 90 days = 2958.90411, 18% x 14 days = 690.41096. Together 3649.31507; rounded apart they would make 3649.31.
    const input: LetterInput = { principalPaise: 1_00_000_00, processingFeePaise: 0, loanDate: "2026-09-01", asOf: "2026-12-14", slabs: letter(NEW_DAYS).facts.slabs, slabBasis: "new_days" };
    expect(letterInterest(input)).toMatchObject({ daysElapsed: 104, interestPaise: 3649_32 });
  });
  test("this month and next month", () => {
    const facts = factsFor(letter(NEW_DAYS));
    expect(facts.MONTH_INTEREST!.values.MONTH_SO_FAR!.shown).toBe("₹864.00"); // 24 days from 1 December x 36
    expect(factsFor(letter(NEW_DAYS, "2026-12-10")).MONTH_INTEREST!.values.MONTH_SO_FAR!.shown).toBe("₹324.00"); // 9 x 36
    expect(factsFor(letter(NEW_DAYS, "2026-12-01")).MONTH_INTEREST!.values.MONTH_SO_FAR!.shown).toBe("₹732.00"); // from 1 November: 29 x 24 + 1 x 36
    expect(nextMonth({ ...letter(NEW_DAYS).facts, loanDate: "2026-09-01", asOf: "2027-02-10" })).toMatchObject({ date: "2027-03-10", interestPaise: 5880_00 }); // 5400 + 10 x 48
    const crossing = factsFor(letter(NEW_DAYS, "2027-02-10")).NEXT_MONTH!;
    expect(crossing.line).not.toContain("LATER_RATE"); // that amount is not all at the later rate
    expect(facts.INTEREST_ONLY!.line).not.toContain("போதும்");
  });
  test("the words: the screen, the summary and an answer say new days only, never the whole period", () => {
    const result = letter(NEW_DAYS);
    const says = "1 மார்ச் 2027 முதல் வரும் நாட்களுக்கு மட்டும் ஆண்டுக்கு 24% வட்டி; அதற்கு முந்தைய நாட்களுக்குப் பழைய விகிதமே.";
    expect(page(result)).toContain("90 days at 12% per year · 25 days at 18% per year");
    expect(page(result)).toContain("Only the days from 1 March 2027 on are at 24% per year; the days before that stay at the old rate.");
    const answer = laterQuestion("31/03/2027 அன்னைக்கு கட்டினா எவ்வளவு?", result)!;
    for (const text of [page(result, "ta"), resultSummary(result, "shown")!, answer.shown]) {
      expect(text).toContain(says);
      expect(text).not.toContain("முழுக் காலத்துக்கும்");
    }
    expect(answer.shown).toContain("31 மார்ச் 2027 அன்று கட்டினால் வட்டி ₹6,888.00, மொத்தம் ₹79,888.00.");
    expect(answerIn("hi", summaryLines(result)!.lines).fellBack).toBeNull();
    expect(answerIn("en" as never, answer.lines, { ...SAVED, en: {} } as never).shown).toContain("A higher interest rate starts on 1 March 2027. The new interest rate is 24% a year.");
  });
  test("the server works out the same figures from the kind of rule alone", () => {
    const body = askBody("மொத்தம் எவ்வளவு?", letter(NEW_DAYS));
    expect(JSON.stringify(body)).not.toMatch(/slabRule|higher rate/);
    expect((readQuestion(JSON.parse(JSON.stringify(body)))!.result as LetterResult).interest).toEqual(letter(NEW_DAYS).interest);
    expect(readQuestion({ ...body, facts: { ...body.facts, slabBasis: "both" } })).toBeNull();
  });
});

describe("a letter that does not make it clear", () => {
  const ASKED = ["அடுத்த மாசம் கட்டினா எவ்வளவு?", "31/03/2027 அன்னைக்கு கட்டினா எவ்வளவு?", "கட்டலைன்னா என்ன ஆகும்?"];
  /** Everything worked out for a later day under either rule. */
  const LATER_AMOUNTS = /5,400|5,448|6,480|8,688|6,888|10,128|4,176|1,080|3,096|4,1(?!40)|₹36\.00/;
  test.each([[null], [undefined], ["Interest is payable at the rates given below."]])("%s: no amount for a later day anywhere", (rule) => {
    const result = letter(rule);
    expect(result.interest).toMatchObject({ basis: null, next: { interestIfPaidByPaise: null, interestFromStartPaise: null, savingPaise: null } });
    expect(result.step).toBeNull();
    const facts = factsFor(result);
    for (const id of ["PER_DAY", "PER_30_DAYS", "SAVING", "INTEREST_LATER", "NEXT_MONTH", "MONTH_INTEREST"] as const) expect(facts[id], id).toBeUndefined();
    const card = renderToStaticMarkup(<LangProvider initial="ta"><TicketCard card={{ ticket: { id: "x", createdAt: 1, confirmed: true, photos: [], draft: { kind: "gold_loan_letter", fields: {}, rows: [] } } as never, result, problem: null, urgent: false, actBy: null }} /></LangProvider>);
    const answers = ASKED.map((q) => laterQuestion(q, result)!.shown);
    for (const text of [page(result, "ta"), card, resultSummary(result, "shown")!, resultSummary(result, "spoken")!, cardSpeech(result)!, ...answers]) {
      expect(text).toContain("இந்தக் கடிதத்தின் வட்டி விதி தெளிவாக இல்லை; கடன் கொடுத்தவரிடம் கேளுங்கள்.");
      expect(text).not.toMatch(LATER_AMOUNTS);
    }
    for (const answer of answers) expect(answer.split(UNCLEAR.ta)).toHaveLength(2); // said once
  });
  test("questions about saving or a later month get the same sentence, by rule, and so does a comparison", () => {
    const result = letter(null);
    for (const q of ["எவ்வளவு மிச்சம்?", "அடுத்த மாசம் எவ்வளவு வட்டி?", "இந்த மாச வட்டி எவ்வளவு?"]) expect(byRule(q, result, factsFor(result)), q).toEqual({ facts: ["RULE_UNCLEAR"], laws: [] });
    expect(compareQuestion("bank-la 9% na evvalavu?", result)!.shown).toBe(UNCLEAR.ta);
  });
  test("today's amount stays, and says that it is at one rate for every day once a second slab has begun", () => {
    expect(page(letter(null))).toContain("₹77,140.00");
    expect(page(letter(null))).toContain(AT_ONE_RATE);
    expect(page(letter(null, "2026-11-01"))).not.toContain(AT_ONE_RATE); // in the first slab both rules agree
    expect(page(letter(NEW_DAYS))).not.toContain(AT_ONE_RATE);
  });
  test("a letter with one rate for every day needs no such sentence", () => {
    const one = letter(null, "2026-12-25", { slabs: [{ withinDays: null, rate: "12", unit: "per_annum" }] });
    expect(one.interest).toMatchObject({ basis: "whole_period", interestPaise: 2760_00 }); // 115 x 24
    expect(one.step).toMatchObject({ kind: "daily", per30DaysPaise: 720_00 });
    expect(page(one, "ta")).not.toContain(UNCLEAR.ta);
  });
});

describe("the letter's own sentence decides", () => {
  test.each([
    "Rate of interest is 24% p.a. However, a lower rate applies to the whole period if interest is paid within the periods below:",
    "The rate for the whole period is decided by the slab in which interest is paid; if interest is not paid within a slab, the next higher slab applies from the date of loan.",
    "If interest is not paid within 90 days, the next higher rate will be charged for the entire loan period.",
    "The higher rate applies with retrospective effect.", "The higher rate applies to the whole period, not only to the days after the slab ends.",
    "கீழ்க்கண்ட காலத்துக்குள் வட்டி செலுத்தினால், முழுக் காலத்துக்கும் குறைந்த விகிதம்", "குறிப்பிட்ட காலத்துக்குள் செலுத்தாவிட்டால், கடன் தேதியிலிருந்தே அடுத்த உயர் விகிதம் பொருந்தும்.",
  ])("the whole period: %s", (rule) => expect(slabBasisOf(rule)).toBe("whole_period"));
  test.each([
    NEW_DAYS, "The new rate is charged for the remaining period only and not from the date of loan.", "The increased rate is charged for days beyond 90 days.",
    "Each day is charged at the rate of the slab in which it falls.", "The higher rate is for subsequent days and shall not apply to the whole period.",
    "90 நாட்களுக்குப் பிறகு வரும் நாட்களுக்கு மட்டும் அதிக வட்டி விகிதம்.", "கூடுதல் நாட்களுக்கு அதிக வட்டி; முழுக் காலத்துக்கும் பொருந்தாது.",
  ])("new days only: %s", (rule) => expect(slabBasisOf(rule)).toBe("new_days"));
  test.each([
    null, undefined, "", "Interest is simple interest charged per day.", "The higher rate shall not apply to the whole period.",
    "If interest is paid within 90 days from the date of loan, the rate is 12%.", "Interest is charged from the date of loan.", "The whole period of loan is 12 months.",
    "If interest is not paid within 90 days after the loan date, the next rate applies.", "கடன் தேதியிலிருந்து 90 நாட்களுக்குள் கட்டினால் 12% விகிதம்.", "90 நாட்களுக்கு மட்டும் 12% வட்டி.",
    "The higher rate applies to the whole period. The higher rate applies to the remaining days.",
  ])("not clear: %s", (rule) => expect(slabBasisOf(rule)).toBeNull());
  test("the three samples print the whole-period sentence; L1's older photo reading was never asked", () => {
    expect(["L1", "L2", "L3", "L1photo"].map((id) => (resultOf(id) as LetterResult).interest.basis)).toEqual(["whole_period", "whole_period", "whole_period", null]);
  });
});

test("a model's wording must say which days, or that it is not clear", () => {
  for (const name of ["letter_next", "letter_next_new_days", "letter_unclear"] as const) {
    expect(checkSentences(name, templateSentences(name)).ok, name).toBe(true);
    const vague = templateSentences(name).map((s) => s.replace("முழுக் காலத்துக்கும் ", "").replace(" மட்டும்", "").replace("தெளிவாக இல்லை", "உள்ளது"));
    expect(checkSentences(name, vague), name).toEqual({ ok: false, reason: "placeholder_misused" });
  }
  expect(checkAnswer({}, [], []).ok).toBe(true);
  expect(rateChanges(letter(NEW_DAYS)).map((c) => c.starts)).toEqual(["2027-03-01"]);
});
