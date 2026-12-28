/**
 * Answers to a person's question. Code works out every fact and writes one sentence for each. A model
 * may only choose facts and law rows and reword our sentences around placeholders; checkAnswer decides
 * whether its wording is used.
 */
import type { LetterResult, Result } from "../app/result";
import { CONVENTION, ON_SCREEN, ON_SCREEN_LAW } from "../app/strings";
import { namesRelative } from "../app/whose";
import { formatDate } from "./dates";
import { auctionLaw, CLAIM, fillIn, NUMBER_WORD, placeholders, rate, UNIT_WORD, type Value } from "./explanation";
import { formatRupees } from "./interest";
import { LAWS, LEGAL_NOTICE, type LawRow } from "./laws";
import { COMPANY_LOAN, COMPANY_LOAN_SPOKEN } from "./lender";
import { monthInterest, nextMonth } from "./letter";
import type { Convention } from "./pawn";
import { spokenDate, spokenDays, spokenRupees, spokenText } from "./tamil_numbers";
import { STEP_LINES, UNCLEAR } from "./templates_ta";
import { line as en, type Line } from "./translated";
import { clean } from "./text";

export const FACT_IDS = [
  "PRINCIPAL", "PAWN_DATE", "LOAN_DATE", "RATE", "COUNTING", "DAYS_SO_FAR", "INTEREST", "TOTAL",
  "DEADLINE", "DEADLINE_TODAY", "DEADLINE_PASSED", "DAYS_LEFT", "PER_DAY", "PER_30_DAYS",
  "SAVING", "SAVING_TODAY", "INTEREST_LATER", "HIGHER_RATE_FROM", "NEXT_RATE_FROM", "PROCESSING_FEE",
  "INTEREST_ONLY", "INTEREST_OR_TOTAL", "MONTH_INTEREST", "NEXT_MONTH", "MATURITY", "GOLD_PRICE_CLAUSE", "PAY_BY_DEADLINE", "RULE_UNCLEAR", "COMPANY_LOAN",
] as const;
export type FactId = (typeof FACT_IDS)[number];

export interface Fact {
  /** For the model, in English. */
  meaning: string;
  /** Our own sentence, used whenever the model's wording is not. */
  line: string;
  /** The same in English, for the languages it is translated into. */
  en: Line[];
  values: Record<string, Value>;
  /** Our sentence is always used: it says more than a reworded one could be checked for. */
  fixed?: true;
  /** Only code adds it to an answer. */
  codeOnly?: true;
}
export type Facts = Partial<Record<FactId, Fact>>;

export const rupees = (paise: number): Value => ({ shown: formatRupees(paise), spoken: spokenRupees(paise) });
export const date = (iso: string): Value => ({ shown: formatDate(iso, "ta"), spoken: spokenDate(iso) });
const days = (n: number): Value => ({ shown: `${n} ${n === 1 ? "நாள்" : "நாட்கள்"}`, spoken: spokenDays(n) });
export { rate };

const COUNTED: Record<Convention, Line> = {
  month_part_full: en("countMonthFull"), month_half_15: en("countMonthHalf", { DAYS: 15 }),
  annual_daily_365: en("countDayYear", { DAYS: 365 }), monthly_daily_30: en("countDayMonth", { DAYS: 30 }),
};

/** Everything about this ticket or letter that an answer may use. No name, number, shop or item is in it. */
export function factsFor(result: Result): Facts {
  const { facts: given, interest, step } = result;
  const facts: Facts = {
    PRINCIPAL: { meaning: "the loan amount (principal) the person borrowed", line: "நீங்கள் வாங்கிய கடன் தொகை {PRINCIPAL}.", en: [en("principal", { AMOUNT: given.principalPaise })], values: { PRINCIPAL: rupees(given.principalPaise) } },
    DAYS_SO_FAR: { meaning: "number of days since the loan started", line: "இதுவரை ஆன நாட்கள்: {DAYS_SO_FAR}.", en: [en("daysSoFar", { DAYS: interest.daysElapsed })], values: { DAYS_SO_FAR: days(interest.daysElapsed) } },
    INTEREST: { meaning: "interest owed up to today", line: "இன்று வரை வட்டி {INTEREST}.", en: [en("interest", { AMOUNT: interest.interestPaise })], values: { INTEREST: rupees(interest.interestPaise) } },
    TOTAL: { meaning: "total to pay today to get the gold back: principal plus interest", line: "அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது {TOTAL}.", en: [en("total", { AMOUNT: interest.totalPaise })], values: { TOTAL: rupees(interest.totalPaise) } },
  };
  if (step?.kind === "daily") {
    facts.PER_DAY = { meaning: "interest added for each day of waiting", line: "ஒரு நாளுக்குக் கூடும் வட்டி {PER_DAY}.", en: [en("perDay", { AMOUNT: step.perDayPaise })], values: { PER_DAY: rupees(step.perDayPaise) } };
    facts.PER_30_DAYS = { meaning: "interest added if the person waits one more month (30 days)", line: STEP_LINES.per_month.ta, en: [en("perMonth", { AMOUNT: step.per30DaysPaise })], values: { PER_30_DAYS: rupees(step.per30DaysPaise) } };
  } else if (step) {
    if (step.daysUntil === 1) facts.SAVING_TODAY = { meaning: "money saved by paying today, because interest goes up tomorrow", line: STEP_LINES.pay_today.ta, en: [en("payOn", { DATE: step.payBy, AMOUNT: step.savingPaise })], values: { SAVE: rupees(step.savingPaise) } };
    else facts.SAVING = { meaning: "the last date to pay before interest goes up, and the money saved by paying by then", line: STEP_LINES.pay_by.ta, en: [en("payBy", { DATE: step.payBy, AMOUNT: step.savingPaise })], values: { PAY_BY: date(step.payBy), SAVE: rupees(step.savingPaise) } };
    facts.INTEREST_LATER = { meaning: "the date the interest next goes up, and the whole interest if paid on that date", line: "{RISE_DATE} அன்று கட்டினால் வட்டி {INTEREST_LATER} ஆகும்.", en: [en("interestLater", { DATE: step.starts, AMOUNT: step.interestFromStartPaise })], values: { RISE_DATE: date(step.starts), INTEREST_LATER: rupees(step.interestFromStartPaise) } };
  }
  if (result.kind === "gold_loan_letter") {
    const { slabs, processingFeePaise } = result.facts;
    const { next, slabIndex } = result.interest;
    facts.LOAN_DATE = { meaning: "the date the loan was taken", line: "கடன் வாங்கிய தேதி {LOAN_DATE}.", en: [en("loanDate", { DATE: given.startDate })], values: { LOAN_DATE: date(given.startDate) } };
    facts.RATE = { meaning: "the interest rate (per cent) charged on this loan now", line: "இப்போதைய வட்டி விகிதம் {RATE}.", en: [en("rateNow", { RATE: slabs[slabIndex]! })], values: { RATE: rate(slabs[slabIndex]!) } };
    facts.PROCESSING_FEE = { meaning: "the processing charge printed on the letter", line: "கடிதத்தில் உள்ள செயலாக்கக் கட்டணம் {PROCESSING_FEE}.", en: [en("fee", { AMOUNT: processingFeePaise })], values: { PROCESSING_FEE: rupees(processingFeePaise) } };
    if (next) {
      const values = { NEXT_SLAB_DATE: date(next.starts), NEXT_RATE: rate(slabs[slabIndex + 1]!) };
      if (next.dearer) facts.HIGHER_RATE_FROM = { meaning: "the date a higher interest rate starts, and that rate", line: "{NEXT_SLAB_DATE} முதல் அதிக வட்டி விகிதம் வரும்: {NEXT_RATE}.", en: [en("higherRate", { DATE: next.starts }), en("thatRate", { RATE: slabs[slabIndex + 1]! })], values };
      else facts.NEXT_RATE_FROM = { meaning: "the date the next interest rate starts, and that rate", line: "{NEXT_SLAB_DATE} முதல் அடுத்த வட்டி விகிதம்: {NEXT_RATE}.", en: [en("nextRate", { DATE: next.starts }), en("thatRate", { RATE: slabs[slabIndex + 1]! })], values };
    }
    addLetterTerms(result, facts);
    return facts;
  }
  const counting = CONVENTION[result.facts.convention].ta.replace(/\.$/, "");
  facts.PAWN_DATE = { meaning: "the date the jewel was pawned", line: "அடகு வைத்த தேதி {PAWN_DATE}.", en: [en("pawnDate", { DATE: given.startDate })], values: { PAWN_DATE: date(given.startDate) } };
  facts.RATE = { meaning: "the interest rate (per cent) charged on this ticket", line: "சீட்டில் உள்ள வட்டி விகிதம் {RATE}.", en: [en("rateOnTicket", { RATE: { rate: result.facts.rate, unit: result.facts.unit } })], values: { RATE: rate(result.facts) } };
  facts.COUNTING = { meaning: "the way the ticket says interest is counted", line: "வட்டி கணக்கிடும் முறை: {COUNTING}.", en: [COUNTED[result.facts.convention]], values: { COUNTING: { shown: counting, spoken: spokenText(counting) } } };
  if (!result.window) {
    facts.COMPANY_LOAN = {
      meaning: "where the last date to pay, the rules, and what happens if it is not paid can be found: this is a bank or finance company loan", fixed: true,
      line: "{COMPANY_LOAN}", en: [en("companyLoan"), en("companyTerms")], values: { COMPANY_LOAN: { shown: COMPANY_LOAN.ta, spoken: COMPANY_LOAN_SPOKEN } },
    };
    return facts;
  }
  const { deadline, daysLeft } = result.window;
  const values = { DEADLINE: date(deadline) };
  // Close to the last date or past it, waiting is not a choice of months.
  if (facts.PER_30_DAYS && daysLeft <= 30 && step?.kind === "daily") Object.assign(facts.PER_30_DAYS, { line: "மாதத்துக்கு {PER_30_DAYS} வட்டி கூடும்.", en: [en("inAMonth", { AMOUNT: step.per30DaysPaise })] });
  if (auctionLaw(result)) facts.PAY_BY_DEADLINE = { meaning: "the last date to pay, after which the shop may auction", line: STEP_LINES.before_deadline.ta, en: [en("beforeDeadline", { DATE: deadline })], values, fixed: true, codeOnly: true };
  if (daysLeft < 0) facts.DEADLINE_PASSED = { meaning: "the last date to redeem the jewel, which has already passed", line: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; அது முடிந்துவிட்டது.", en: [en("deadlinePassed", { DATE: deadline })], values };
  else if (daysLeft === 0) facts.DEADLINE_TODAY = { meaning: "the last date to redeem the jewel, which is today", line: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; அது இன்றுதான்.", en: [en("deadline", { DATE: deadline }), en("deadlineToday")], values };
  else {
    facts.DEADLINE = { meaning: "the last date to redeem the jewel", line: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}.", en: [en("deadline", { DATE: deadline })], values };
    facts.DAYS_LEFT = { meaning: "how many days are left until the last date to redeem the jewel", line: "கடைசித் தேதிக்கு இன்னும் {DAYS_LEFT} இருக்கிறது.", en: [en("daysToDeadline", { DAYS: daysLeft })], values: { DAYS_LEFT: days(daysLeft) } };
  }
  return facts;
}

const RECALL = "கடன் காலம் முடியும் முன்பே பணத்தைத் திருப்பிக் கேட்கலாம்";
const TOP_UP = "வித்தியாசத்தைக் கட்டவோ கூடுதல் நகை தரவோ கேட்கலாம்";
/** Only wording we recognise is put into Tamil. Anything else is quoted and left at that. */
function clauseMeaning(clause: string): Value & { en: Line } {
  const [recall, topUp] = [/\b(?:recall|repay|repayment|foreclose|call back)\b/i.test(clause), /\b(?:difference|shortfall|additional|more gold|top.?up)\b/i.test(clause)];
  const says = /\b(?:not|no|never|without)\b/i.test(clause) || recall === topUp ? null : recall ? RECALL : TOP_UP;
  const quote = `“${clause.replace(/\.$/, "")}”`;
  const key = says === null ? "clauseOther" : says === RECALL ? "clauseRecall" : "clauseTopUp";
  return { shown: says ? `${says} (${quote})` : quote, spoken: says ?? "அதைத் திரையில் படிக்கலாம்", en: en(key, {}, clause.replace(/\.$/, "")) };
}

/** What the letter's own terms say about paying only the interest, one month's interest, and the period. */
function addLetterTerms({ facts: given, interest, asOf, maturity }: LetterResult, facts: Facts) {
  const { slabs, goldPriceClause } = given;
  const { slabIndex, next, basis } = interest;
  const input = { ...given, loanDate: given.startDate, asOf };
  const now = rate(slabs[slabIndex]!);
  facts.INTEREST_ONLY = {
    meaning: "whether paying only the interest is enough, or the full amount is needed, to keep the lower rate", fixed: true,
    ...(basis === "whole_period" && next?.dearer
      ? { line: "{PAY_BY}-க்குள் வட்டியை மட்டும் கட்டினாலே போதும்; வட்டி விகிதம் {RATE} என்றே இருக்கும். அதற்குப் பிறகு கட்டினால் {NEXT_RATE}.", en: [en("interestEnough", { DATE: next.payBy }), en("rateStays", { RATE: slabs[slabIndex]! }), en("rateAfter", { RATE: slabs[slabIndex + 1]! })], values: { PAY_BY: date(next.payBy), RATE: now, NEXT_RATE: rate(slabs[slabIndex + 1]!) } }
      : { line: !next && slabIndex > 0 ? "குறைந்த வட்டி விகிதத்துக்கான காலம் முடிந்துவிட்டது; இப்போது வட்டி விகிதம் {RATE}." : "இப்போது வட்டி விகிதம் {RATE}.", en: [...(!next && slabIndex > 0 ? [en("lowRateOver")] : []), en("rateNow", { RATE: slabs[slabIndex]! })], values: { RATE: now } }),
  };
  facts.INTEREST_OR_TOTAL = {
    meaning: "the two amounts side by side: only the interest, or everything to get the gold back", fixed: true,
    line: "இன்று வட்டி மட்டும் {INTEREST}; நகையை மீட்க முழுத் தொகை {TOTAL}.", en: [en("interestAlone", { AMOUNT: interest.interestPaise }), en("fullAmount", { AMOUNT: interest.totalPaise })], values: { INTEREST: rupees(interest.interestPaise), TOTAL: rupees(interest.totalPaise) },
  };
  if (!basis) facts.RULE_UNCLEAR = {
    meaning: "that the letter's interest rule is not clear, so what is owed on any later day, or saved by paying early, cannot be said", fixed: true,
    line: UNCLEAR.ta, en: [en("ruleUnclear")], values: {},
  };
  const month = monthInterest(input, interest);
  if (basis) facts.MONTH_INTEREST = {
    meaning: "the interest of this month alone, not of the whole time since the loan was taken", fixed: true,
    line: "இந்த மாத வட்டி, {MONTH_START} முதல் இன்று வரை, {MONTH_SO_FAR}. இதே விகிதத்தில் {MONTH_DAYS} ஆனால் {MONTH_FULL}.",
    en: [en("monthSoFar", { DATE: month.from, AMOUNT: month.soFarPaise }), en("monthFull", { DAYS: 30, AMOUNT: month.per30DaysPaise })],
    values: { MONTH_START: date(month.from), MONTH_SO_FAR: rupees(month.soFarPaise), MONTH_DAYS: days(30), MONTH_FULL: rupees(month.per30DaysPaise) },
  };
  const later = nextMonth(input);
  if (later) {
    const crosses = later.slabIndex !== slabIndex;
    const allAtLater = crosses && basis === "whole_period"; // with new days only, that day's interest is at more than one rate
    const paid = `{NEXT_MONTH_DATE} அன்று கட்டினால்${allAtLater ? " {LATER_RATE} விகிதத்தில்" : ""} வட்டி {LATER_INTEREST}, மொத்தம் {LATER_TOTAL}.`;
    const [hold, rateThen] = [crosses ? next!.payBy : later.rateUntil, allAtLater ? [en("nextMonthRate", { RATE: slabs[later.slabIndex]! })] : []];
    const paidEn = [en("nextMonthInterest", { DATE: later.date, AMOUNT: later.interestPaise }), ...rateThen, en("nextMonthTotal", { AMOUNT: given.principalPaise + later.interestPaise })];
    const holds = hold ? [en("rateHolds", { DATE: hold })] : [en("noOtherRate")];
    facts.NEXT_MONTH = {
      en: crosses ? [...holds, ...paidEn] : [...paidEn, ...holds],
      meaning: "what to pay one month from now, and until when the present interest rate holds", fixed: true,
      line: crosses ? `இப்போதைய வட்டி விகிதம் {RATE_UNTIL} வரை மாறாது. ${paid}` : `${paid} ${later.rateUntil ? "இந்த வட்டி விகிதம் {RATE_UNTIL} வரை மாறாது." : "இதற்குப் பிறகு வேறு வட்டி விகிதம் கடிதத்தில் இல்லை."}`,
      values: {
        NEXT_MONTH_DATE: date(later.date), LATER_INTEREST: rupees(later.interestPaise), LATER_TOTAL: rupees(given.principalPaise + later.interestPaise),
        ...(crosses ? { ...(allAtLater && { LATER_RATE: rate(slabs[later.slabIndex]!) }), RATE_UNTIL: date(next!.payBy) } : later.rateUntil && { RATE_UNTIL: date(later.rateUntil) }),
      },
    };
  }
  if (maturity) facts.MATURITY = {
    meaning: "the date the period of the loan ends", fixed: true,
    line: maturity.daysLeft < 0 ? "கடன் காலம் {MATURITY} அன்று முடிந்துவிட்டது." : "கடன் காலம் முடியும் தேதி {MATURITY}.", en: [en(maturity.daysLeft < 0 ? "maturityPassed" : "maturity", { DATE: maturity.date })], values: { MATURITY: date(maturity.date) },
  };
  // What it says in plain Tamil when we know its words, then the words themselves. The voice cannot read English.
  if (goldPriceClause) {
    const { en: clause, ...value } = clauseMeaning(goldPriceClause);
    facts.GOLD_PRICE_CLAUSE = {
      meaning: "what the letter itself says happens if the gold price falls", fixed: true,
      line: "தங்க விலை குறைந்தால் என்ன என்று உங்கள் கடிதம் சொல்கிறது: {CLAUSE}.", en: [clause], values: { CLAUSE: value },
    };
  }
}

/** The law rows an answer may quote. None for a letter or a bank or finance company loan, and not the one-year row if a longer period was agreed. */
export const lawsFor = (result: Result, laws: readonly LawRow[] = LAWS): LawRow[] =>
  result.kind === "gold_loan_letter" || !result.window ? [] : laws.filter((row) => row.verified && !(row.id === "act-11-1" && result.facts.agreedMonths !== null));

// ---- the check on a model's wording ----

/** What a sentence must say for its values to mean what we computed. */
const ABOUT: Partial<Record<FactId, RegExp>> = {
  PRINCIPAL: /(?:கடன்|அசல்)[^{]*\{PRINCIPAL/u,
  PAWN_DATE: /அடகு[^{]*\{PAWN_DATE/u,
  LOAN_DATE: /கடன்[^{]*\{LOAN_DATE/u,
  RATE: /விகித[^{]*\{RATE/u,
  COUNTING: /கணக்கிடு[^{]*\{COUNTING/u,
  DAYS_SO_FAR: /இதுவரை[^{]*\{DAYS_SO_FAR/u,
  INTEREST: /^(?=.*வரை).*வட்டி[^{]*\{INTEREST\}/u,
  TOTAL: /மொத்த[^{]*\{TOTAL/u,
  DEADLINE: /கடைசி[^{]*\{DEADLINE/u,
  DEADLINE_TODAY: /கடைசி[^{]*\{DEADLINE\}.*இன்று/u,
  DEADLINE_PASSED: /கடைசி[^{]*\{DEADLINE\}.*முடிந்துவிட்டது/u,
  DAYS_LEFT: /கடைசி.*இன்னும் \{DAYS_LEFT/u,
  PER_DAY: /நாளு.*(?:வட்டி|கூடு)/u,
  PER_30_DAYS: /மாத.*\{PER_30_DAYS\}.*(?:கூடு|சேரு)/u,
  SAVING: /\{PAY_BY\}-க்குள்.*\{SAVE\}.*மிச்ச/u,
  SAVING_TODAY: /இன்றே.*\{SAVE\}.*மிச்ச/u,
  INTEREST_LATER: /\{RISE_DATE\} அன்று கட்டினால்[^{]*வட்டி[^{]*\{INTEREST_LATER/u,
  HIGHER_RATE_FROM: /\{NEXT_SLAB_DATE\} முதல்[^{]*அதிக[^{]*விகித[^{]*\{NEXT_RATE/u,
  NEXT_RATE_FROM: /\{NEXT_SLAB_DATE\} முதல்[^{]*விகித[^{]*\{NEXT_RATE/u,
  PROCESSING_FEE: /கட்டண[^{]*\{PROCESSING_FEE/u,
};
/** Advice, a yes or no, prices and banks are never the model's to state. */
const NOT_ITS_JOB = /விலை|வங்கி|பேங்க்|சந்தை|நல்லது|நல்ல |சிறந்த|வேண்டாம்|இல்லை|கூடாது|கட்டாம|தேவை|லாம்(?![\p{L}\p{M}])|முடியும்|ஆம்(?![\p{L}\p{M}])/u;
const MOST_WORDS = 12;

export type AnswerRejection = "wrong_shape" | "not_plain_tamil" | "has_number" | "forbidden_claim" | "wrong_placeholders" | "wrong_meaning";
export type CheckedAnswer = { ok: true; sentences: string[] } | { ok: false; reason: AnswerRejection };

/** One sentence for each chosen fact, saying what that fact is and nothing more. */
export function checkAnswer(facts: Facts, chosen: readonly FactId[], raw: unknown): CheckedAnswer {
  const reject = (reason: AnswerRejection): CheckedAnswer => ({ ok: false, reason });
  if (!Array.isArray(raw) || raw.length !== chosen.length || !raw.every((s) => typeof s === "string" && s.length <= 200)) return reject("wrong_shape");
  const outside = (s: string) => s.replace(/\{[^{}]*\}/g, " ");
  // Before clean(), which turns Tamil numerals into Western ones.
  if (raw.some((s: string) => /\p{N}/u.test(outside(s)))) return reject("has_number");
  const sentences = raw.map((s: string) => clean(s).replace(/ ([.,;!?])/g, "$1")).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`));
  for (const [i, s] of sentences.entries()) {
    const id = chosen[i]!;
    const plain = outside(s);
    const words = plain.split(/[^\p{Script=Tamil}]+/u).filter(Boolean);
    if (/[.!?]\s/.test(s) || words.length > MOST_WORDS || /\?/.test(s)) return reject("wrong_shape");
    if (words.some((w) => NUMBER_WORD.test(w))) return reject("has_number");
    if (/[^\p{Script=Tamil}\s.,;:!'"“”‘’()-]/u.test(plain) || UNIT_WORD.test(plain)) return reject("not_plain_tamil");
    if (CLAIM.test(plain) || NOT_ITS_JOB.test(plain)) return reject("forbidden_claim");
    const [used, wanted] = [placeholders(s), Object.keys(facts[id]?.values ?? {})];
    if (used.length !== wanted.length || !wanted.every((p) => used.includes(p))) return reject("wrong_placeholders");
    const glued = /[\p{L}\p{M}]\{|\}[\p{L}\p{M}{]/u.test(s) || /\}-(?!க்குள்)/u.test(s);
    const passed = /முடிந்து|கடந்து|தாண்டி/u.test(plain);
    if (glued || !ABOUT[id]?.test(s) || passed !== (id === "DEADLINE_PASSED")) return reject("wrong_meaning");
    if (namesRelative(plain)) return reject("wrong_meaning"); // "the jewel Amma bought": nothing here says who did what
    if (id !== "TOTAL" && /மொத்த/u.test(plain)) return reject("wrong_meaning");
  }
  return { ok: true, sentences };
}

// ---- the answer on the phone ----

/** The rows as they are spoken after an answer, always with the legal notice. */
export const lawSpeech = (rows: readonly LawRow[]) => spokenText([...rows.map((row) => row.plain_ta), LEGAL_NOTICE.ta].join(" "));

/** The chosen facts without any whose every value another one also says, so no figure is said twice. */
export function withoutRepeats(facts: Facts, chosen: readonly FactId[]): FactId[] {
  const values = (id: FactId) => Object.values(facts[id]!.values).map((v) => v.shown);
  const kept = [...chosen];
  for (const id of chosen) {
    const others = new Set(kept.filter((k) => k !== id).flatMap(values));
    if (kept.length > 1 && values(id).length > 0 && values(id).every((v) => others.has(v))) kept.splice(kept.indexOf(id), 1);
  }
  return kept;
}

/** What the server sends back. Every value is filled in on the phone, from its own copy of the facts. */
export interface Reply {
  facts: FactId[];
  sentences: string[];
  laws: string[];
  /** The question names a relative, so the answer says which ticket it is about. */
  onScreen: boolean;
}
export interface Answer {
  /** Always Tamil. When just the law answers the question, one plain line of it. */
  shown: string;
  laws: LawRow[];
  spoken: string;
  /** The same answer in English, for translation. Empty when only the law answers: law rows are quoted, never translated. */
  lines: Line[];
}

/** The answer when the paper does not say. */
export const notToldLines = (kind: Result["kind"]): Line[] => [en(kind === "pawn_ticket" ? "notToldTicket" : "notToldLetter"), en("canAsk")];

/** Throws if the reply does not fit this ticket, so nothing half-filled is ever shown. */
export function answerFrom(result: Result, reply: Reply): Answer {
  const facts = factsFor(result);
  const laws = reply.laws.map((id) => {
    const row = lawsFor(result).find((r) => r.id === id);
    if (!row) throw new Error("a law row that does not apply");
    return row;
  });
  const values = Object.assign({}, ...reply.facts.map((id) => {
    if (!facts[id]) throw new Error("a fact this ticket does not have");
    return facts[id].values;
  })) as Record<string, Value>;
  if (reply.sentences.length === 0 && laws.length === 0) throw new Error("an empty answer");
  const say = (as: keyof Value) => {
    if (reply.sentences.length === 0) return `${reply.onScreen ? `${ON_SCREEN_LAW}: ` : ""}${laws[0]!.short_ta}`;
    const text = fillIn(reply.sentences, { values }, as);
    return reply.onScreen ? `${ON_SCREEN[result.kind]}, ${text}` : text;
  };
  const law = laws.length > 0 ? [lawSpeech(laws)] : [];
  const about = reply.onScreen ? [en(result.kind === "pawn_ticket" ? "onScreenTicket" : "onScreenLetter")] : [];
  return { shown: say("shown"), laws, spoken: [say("spoken"), ...law].join(" "), lines: [...about, ...reply.facts.flatMap((id) => facts[id]!.en)] };
}
