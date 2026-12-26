/**
 * "If I pay next month?", "I can't pay for 2 months, what happens?": decided and answered on the phone by
 * lib/rules/later.ts, so the question is not sent anywhere. Anything unclear is left to the usual answer.
 */
import type { Answer } from "../rules/answer";
import { addDays, addMonths, isIsoDate } from "../rules/dates";
import { laterAnswer } from "../rules/later";
import { clean } from "../rules/text";
import { ONES } from "./compare_question";
import type { Result } from "./result";
import { ON_SCREEN } from "./strings";
import { whoseTicket } from "./whose";

const LETTER = "[\\p{L}\\p{M}]";
/** Up to the end of the word. */
const REST = `${LETTER}*`;
const START = `(?<![\\p{L}\\p{M}\\d])`;
const re = (source: string, flags = "iu") => new RegExp(source, flags);

// ---- which days ----

const DAY = "நா[ளட]|டே(?:ஸ்?)?(?!ட்)|days?\\b|naa?l";
const WEEK = "வார|வீக்|weeks?\\b|vaa?ra";
const MONTH = "மாச|மாத|மந்த்|மன்த்|months?\\b|maa?s[ao]|maa?dh?a";
const YEAR = "வருஷ|வருட|ஆண்டு|இயர்|years?\\b|varus[hu]a|varud[ha]";
const THIS = `${START}(?:இந்த|திஸ்|this|indh?a)\\s*`;
const NEXT = `${START}(?:அடுத்த|நெக்ஸ்ட்|வர்ற|வரும்|வருகிற|next|coming|adut?h?tha|varra)\\s*`;

const ENGLISH: [string, number][] = [
  ["ஒன்|one|an?", 1], ["டூ|two", 2], ["த்ரீ|three", 3], ["ஃபோர்|போர்|four", 4], ["ஃபைவ்|பைவ்|five", 5], ["சிக்ஸ்|six", 6],
  ["seven", 7], ["eight", 8], ["nine", 9], ["ten", 10], ["eleven", 11], ["twelve", 12],
];
const NUMBERS = [...ONES, ...ENGLISH];
const NUMBER_WORD = re(`${START}(${NUMBERS.map(([w]) => w).join("|")})(?=\\s*(?:${DAY}|${WEEK}|${MONTH}|${YEAR}))`, "giu");
const digits = (text: string) => text.replace(NUMBER_WORD, (word) => String(NUMBERS.find(([w]) => re(`^(?:${w})$`).test(word))![1]));

const MONTHS = [
  "ஜனவரி|january|jan\\b", "பிப்ரவரி|பெப்ரவரி|february|feb\\b", "மார்ச்|march", "ஏப்ரல்|april|apr\\b", `மே(?!${LETTER})|may\\b`, "ஜூன்|ஜுன்|june|jun\\b",
  "ஜூலை|ஜுலை|july|jul\\b", "ஆகஸ்ட்|august|aug\\b", "செப்டம்பர்|செப்டெம்பர்|september|sept?\\b", "அக்டோபர்|ஒக்டோபர்|october|oct\\b", "நவம்பர்|november|nov\\b", "டிசம்பர்|december|dec\\b",
];
/** Tamil may join an ending to a month, and drops its last mark to do it: டிசம்பரில். */
const MONTH_NAMES = MONTHS.map((names) => names.replaceAll("ர்", "ர்?").replaceAll("ல்", "ல்?").replaceAll("ன்", "ன்?"));
const ANY_MONTH = MONTH_NAMES.join("|");
const monthOf = (name: string) => MONTH_NAMES.findIndex((names) => re(`^(?:${names})`).test(name)) + 1;
const ORDINAL = "(?:\\s*-?\\s*(?:ஆம்|ம்|st|nd|rd|th))?";

const two = (n: number) => String(n).padStart(2, "0");
const iso = (year: number, month: number, day: number) => `${year}-${two(month)}-${two(day)}`;
const monthEnd = (year: number, month: number) => addDays(addMonths(iso(year, month, 1), 1), -1);

/** Counted from some other day, or time that has already gone by: "3 months ago", "it has been 3 months". */
const GONE_BY = /^\S*\s*(?:முன்|ஆச்சு|ஆகுது|ஆயிடுச்சு|ஆயிருச்சு|ஆகிவிட்டது|ago\b|before\b|already\b)|^\S*(?:மா|மாக|மாச்சு|ளா|ளாக)(?![\p{L}\p{M}])/iu;
const WILL_NOT = /ன்னா|கட்டாம|கட்டாவிட்|கட்டாட்டி|முடியாது|மாட்டே|\bif\b|\bcan'?t\b|\bcannot\b|\bwon'?t\b/iu;
/** Farther than this is a word heard wrongly. */
const MOST_YEARS = 10;

/** The days a question names, in order, counted from the as-of date. Null when one of them cannot be right. */
export function daysNamed(question: string, asOf: string): string[] | null {
  let text = digits(clean(question));
  const [year, month] = [Number(asOf.slice(0, 4)), Number(asOf.slice(5, 7))];
  const found: string[] = [];
  const years: number[] = [];
  let unclear = false;
  /** Takes every match out of the text, so nothing is read twice. */
  const take = (source: string, use: (m: string[], after: string) => string | void) => {
    text = text.replace(re(source, "giu"), (...args) => {
      const groups = args.at(-1) !== null && typeof args.at(-1) === "object" ? 3 : 2;
      const [offset, whole] = [args.at(-groups) as number, args.at(-groups + 1) as string];
      const day = use(args.slice(0, -groups) as string[], whole.slice(offset + (args[0] as string).length));
      if (day) found.push(day);
      return " | ";
    });
  };
  const onDay = (y: number, m: number, d: number) => { const day = iso(y, m, d); if (isIsoDate(day)) return day; unclear = true; };
  const nextYear = re(`${NEXT}(?:${YEAR})`).test(text);
  /** The year a month without one means: the next time it comes. */
  const yearFor = (m: number, d: number) => (nextYear ? year + 1 : iso(year, m, d) >= asOf ? year : year + 1);

  take("(?<!\\d)(\\d{1,2})\\s?[-/.]\\s?(\\d{1,2})\\s?[-/.]\\s?(\\d{4}|\\d{2})(?!\\d)", ([, d, m, y]) => onDay(Number(y) + (y!.length === 2 ? 2000 : 0), Number(m), Number(d)));
  const named = (name: string, d: string, y?: string) => { const m = monthOf(name); return onDay(y ? Number(y) : yearFor(m, Number(d)), m, Number(d)); };
  take(`(?<!\\d)(\\d{1,2})${ORDINAL}\\s*(?:தேதி\\s*)?(?:of\\s*)?(${ANY_MONTH})(?:${REST}\\s*,?\\s*(20\\d\\d))?${REST}`, ([, d, m, y]) => named(m!, d!, y));
  take(`${START}(${ANY_MONTH})${REST}\\s*(\\d{1,2})(?!\\d)${ORDINAL}(?:\\s*,?\\s*(20\\d\\d)(?!\\d))?`, ([, m, d, y]) => named(m!, d!, y));
  // "the 5th", and "the 5th of next month".
  take(`(?:(${NEXT})(?:${MONTH})${REST}\\s*)?(?<!\\d)(\\d{1,2})${ORDINAL}\\s*(?:தேதி|தேதி|th?ee?dh?i\\b)`, ([, next, d]) => {
    const first = next || iso(year, month, Number(d)) < asOf ? addMonths(iso(year, month, 1), 1) : asOf;
    return onDay(Number(first.slice(0, 4)), Number(first.slice(5, 7)), Number(d));
  });

  take(`(?<![\\d.,])(\\d{1,4}(?:\\.5)?)\\s*-?\\s*(?:(${DAY})|(${WEEK})|(${MONTH})|(${YEAR}))`, ([, count, d, w, m], after) => {
    if (GONE_BY.test(after) && !(WILL_NOT.test(text) && !/^\S*\s*(?:முன்|ago\b)/iu.test(after))) return;
    const n = Number(count);
    const half = n % 1 !== 0;
    if (n === 0 || (half && (d || w))) { unclear = true; return; }
    if (d) return addDays(asOf, n);
    if (w) return addDays(asOf, n * 7);
    if (m) return addDays(addMonths(asOf, Math.floor(n)), half ? 15 : 0);
    return addMonths(asOf, n * 12);
  });

  take(`${START}(${ANY_MONTH})${REST}(?:\\s*,?\\s*(20\\d\\d)(?!\\d))?`, ([, name, y]) => { const m = monthOf(name!); return monthEnd(y ? Number(y) : yearFor(m, 28), m); });
  take(`${START}(?:நாளை\\s*மறுநாள்|நாளன்னைக்கு|நாளன்னிக்கு|day after tomorrow)`, () => addDays(asOf, 2));
  take(`${START}(?:நாளை|டுமாரோ|tomorrow|naalai)${REST}`, () => addDays(asOf, 1));
  // A week ends on Sunday.
  take(`${THIS}(?:${WEEK})`, () => addDays(asOf, (7 - new Date(asOf).getUTCDay()) % 7));
  take(`${NEXT}(?:${WEEK})`, () => addDays(asOf, 7));
  take(`${THIS}(?:${MONTH})`, () => monthEnd(year, month));
  take(`${NEXT}(?:${MONTH})`, () => addMonths(asOf, 1));
  take(`${NEXT}(?:${YEAR})`, () => void years.push(year + 1));
  take(`${THIS}(?:${YEAR})`, () => `${year}-12-31`);
  take("(?<![\\d,.₹])(20\\d\\d)(?![\\d,.]?\\d)", ([, y]) => void years.push(Number(y)));

  // A whole year is its first and last day, unless another day in it is named: "next year, in about 2 months".
  for (const y of years) if (!found.some((d) => d.startsWith(`${y}-`))) found.push(y === year ? asOf : `${y}-01-01`, `${y}-12-31`);
  const days = [...new Set(found)].sort();
  return unclear || days.some((d) => d < asOf || d > addMonths(asOf, MOST_YEARS * 12)) ? null : days;
}

// ---- what is asked ----

/** கட்டணம் is a charge, not paying. */
const PAY = /கட்ட(?!ண(?:ம்|த்|ங்))|கட்டி|கட்டு|பே\s*பண்|பணம்\s*(?:தர|கொடு)|மீட்|திருப்பி|அடைச்ச|அடைக்க|க்ளோஸ்|குளோஸ்|செட்டில்|\b(?:re)?pay(?:ing|ment)?\b|\bredeem|\bclos|\bsettle|\bkatt/iu;
const NOT_PAYING = /கட்டல(?!ா)|கட்டாம|கட்டாவிட்|கட்டாட்டி|கட்டவில்லை|(?:கட்ட|பண்ண|மீட்க|அடைக்க|திருப்ப)\s*(?:முடியா|முடியல|மாட்டே)|பண்ணல(?!ா)|பண்ணாம|பண்ணாட்டி|மீட்கல(?!ா)|மீட்காம|மீட்காவிட்|\b(?:do not|don'?t|cannot|can ?not|can'?t|won'?t|not|never|stop|without|unable to)\s+(?:\w+\s+)?pay|\b(?:unpaid|default)\b|\bkattal(?:a|ai)?na|\bkattama/iu;
const WHAT_THEN = /என்ன\s*(?:ஆகு|ஆவு|ஆயிடு|நடக்|பண்ணுவ|செய்வ|பிர|ப்ரா)|என்னாகு|என்னாவு|ப்ராப்ளம்|பிராப்ளம்|ப்ராப்ளெம்|பிரச்ச|பிரச்சி|ஏல|ஆக்ஷன்|விளைவு|what (?:will |would )?happen|\bproblem|\bauction|\bconsequence|enna aa?g/iu;
const TODAY = /இன்னைக்கு|இன்னிக்கு|இன்றைக்கு|இன்று|\btoday\b|\bright now\b|innaikk?u/iu;
const HOW_MUCH = /எவ்வள|எவ்ளோ|எவ்ளவு|எத்தனை|பெண்டிங்|பாக்கி|how much|\bpending\b|\bevlo\b|evv?al/iu;
const CLOSES = /க்ளோஸ்|குளோஸ்|செட்டில்|(?:கடன்|லோன்|கணக்கு)\S*\s*முடி|\bclos|\bsettle/iu;
const MORE = /எவ்(?:வளவு|ளோ|ளவு)\s*(?:வட்டி\s*)?(?:கூடு|அதிகமா|ஏறு)|how much more/iu;

/** Another question altogether, though it may name a day. */
const NOT_THIS = [
  /[%₹]|சதவீத|சதவிகித|பர்ச|பெர்ச|per\s?cent/iu,
  /\d\s*(?:ரூபா|rs\b|rupees?\b|lakhs?\b|லட்ச|ஆயிர)|\brs\.?\s*\d|ஆயிர|லட்ச|பாதி|கொஞ்ச|\b(?:part|half|some)\b/iu, // part of the amount
  /மிச்ச|\bsav(?:e|ing)/iu,
  /வட்டி(?:ய|யை)?\s*(?:மட்டு)|\bonly (?:the |pay )?(?:the )?interest|\binterest only|\bjust (?:the )?interest/iu,
  /சட்ட|\blaw\b|\blegal/iu,
  /விலை|மதிப்ப|\bprice|\bvalue/iu,
  /புதுப்பி|நீட்டி|ரினிவ|ரென்யூ|\brenew|\bextend|\btop.?up/iu,
  /கட்டிட்டே|கட்டியிரு|கட்டியாச்சு|கட்டினேன்(?!னா|\s*னா)|\b(?:have|has|already) paid\b|\bi paid\b/iu, // already paid
  /1\s*நாளைக்கு|\b(?:a|per|each|every) day\b/iu, // interest for each day
];
/** A stretch of interest, not a day to pay on: "3 மாச வட்டி", "இந்த மாச வட்டி". */
const INTEREST_OF = /(?:மாச|மாத|வார|வருஷ|வருட)\s*வட்டி|(?:month|week|year)(?:'?s'?)?\s+interest/iu;

/** Undefined when it is not this kind of question. Null when it is about a ticket that is not on the screen. */
export function laterQuestion(question: string, result: Result): Answer | null | undefined {
  const text = digits(clean(question));
  if (!PAY.test(text) || NOT_THIS.some((other) => other.test(text))) return undefined;
  const notPaying = NOT_PAYING.test(text);
  if (INTEREST_OF.test(text) && !notPaying) return undefined;
  const dates = daysNamed(text, result.asOf);
  if (!dates || dates.length > 3) return undefined;
  const unpaid = notPaying && (WHAT_THEN.test(text) || dates.length > 0);
  if (!unpaid && dates.length === 0) return undefined;
  // "within 90 days" is a row of the letter's own table, counted from the loan date.
  if (result.kind === "gold_loan_letter" && result.facts.slabs.some((s) => s.withinDays !== null && re(`(?<!\\d)${s.withinDays}\\s*(?:${DAY})`).test(text))) return undefined;
  const whose = whoseTicket(text);
  if (whose === "different_ticket") return null;
  return laterAnswer(result, {
    dates, unpaid, today: TODAY.test(text) && HOW_MUCH.test(text), closes: CLOSES.test(text) && !unpaid, more: MORE.test(text),
    onScreen: whose === "relative" ? `${ON_SCREEN[result.kind]}, ` : "",
  });
}
