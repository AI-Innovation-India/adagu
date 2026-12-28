/** The spoken explanation: which case applies, the values code fills in, and the check on a model's wording. */
import type { Result } from "../app/result";
import { UNIT } from "../app/strings";
import { formatDate } from "./dates";
import { formatRupees, type Rate } from "./interest";
import { LAWS, LEGAL_NOTICE, type LawRow } from "./laws";
import { COMPANY_LOAN, COMPANY_LOAN_SPOKEN } from "./lender";
import type { NextStep } from "./next_step";
import { spokenDate, spokenDays, spokenPercent, spokenRupees, spokenText } from "./tamil_numbers";
import { INTEREST, STEP_LINES, TEMPLATES, TOTAL, UNCLEAR, type ExplainCase, type Placeholder, type StepCase } from "./templates_ta";
import { clean } from "./text";
import { line, type Line } from "./translated";

/** The same value for the screen (digits) and for the voice (Tamil words). */
export interface Value {
  shown: string;
  spoken: string;
}
export interface Explanation {
  case: ExplainCase;
  values: Partial<Record<Placeholder, Value>>;
}

export const placeholders = (text: string) => [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!);

/** Every placeholder of a case is required; its template uses exactly these. */
export const REQUIRED = Object.fromEntries(
  Object.entries(TEMPLATES).map(([name, { lines }]) => [name, lines.flatMap((l) => placeholders(l.ta)) as Placeholder[]]),
) as Record<ExplainCase, Placeholder[]>;

const rupees = (paise: number): Value => ({ shown: formatRupees(paise), spoken: spokenRupees(paise) });
const date = (iso: string): Value => ({ shown: formatDate(iso, "ta"), spoken: spokenDate(iso) });
const days = (n: number): Value => ({ shown: `${n} ${n === 1 ? "நாள்" : "நாட்கள்"}`, spoken: spokenDays(n) });

export const rate = ({ rate: r, unit }: Rate): Value => ({ shown: `${UNIT[unit].ta} ${r}%`, spoken: `${UNIT[unit].ta} ${spokenPercent(r)}` });

/** Null for a bank or finance company loan read as a ticket, or if the law row that the past-window text depends on is missing or unverified. */
export function explanationFor(result: Result, laws = LAWS): Explanation | null {
  const base = { INTEREST: rupees(result.interest.interestPaise), TOTAL: rupees(result.interest.totalPaise) };
  if (result.kind === "gold_loan_letter") {
    const { next, basis, slabIndex } = result.interest;
    if (!basis) return { case: "letter_unclear", values: base };
    if (!next) return { case: "letter_top", values: base };
    const values = { ...base, NEXT_SLAB_DATE: date(next.starts) };
    if (!next.dearer) return { case: "letter_next_no_saving", values };
    const NEXT_RATE = rate(result.facts.slabs[slabIndex + 1]!);
    if (basis === "new_days") return { case: "letter_next_new_days", values: { ...values, NEXT_RATE } };
    return { case: "letter_next", values: { ...base, PAY_BY: date(next.payBy), SAVE: rupees(next.savingPaise!), NEXT_RATE } };
  }
  if (!result.window) return null;
  const { deadline, daysLeft, status } = result.window;
  const values = { ...base, DEADLINE: date(deadline) };
  if (status === "PAST") {
    const row = laws.find((r) => r.id === "act-11-2" && r.verified);
    if (!row) return null;
    const text = row.plain_ta.replace(/\.$/, "");
    return { case: "ticket_past", values: { ...values, STILL_REDEEMABLE: { shown: text, spoken: text } } };
  }
  if (daysLeft === 0) return { case: "ticket_last_day", values };
  return { case: status === "CLOSE" ? "ticket_close" : "ticket_open", values: { ...values, DAYS_LEFT: days(daysLeft) } };
}

export const templateSentences = (name: ExplainCase) => TEMPLATES[name].lines.map((l) => l.ta);

export function fillIn(sentences: readonly string[], { values }: Pick<Explanation, "values">, as: keyof Value): string {
  const text = sentences.join(" ");
  return (as === "spoken" ? text.replaceAll("}-", "}") : text).replace(/\{(\w+)\}/g, (_, name: Placeholder) => {
    const value = values[name];
    if (!value) throw new Error(`no value for ${name}`);
    return value[as];
  });
}

// ---- the check on a model's wording ----

export type Rejection =
  | "wrong_shape" | "has_digit" | "has_number_word" | "unknown_placeholder" | "missing_placeholder"
  | "placeholder_misused" | "not_plain_tamil" | "forbidden_claim";

/**
 * Tamil number words, by how a word starts, in written and spoken forms. Deliberately wide: it also
 * stops ஒரு meaning "a". A wrong rejection costs nothing, because our template is shown instead.
 */
export const NUMBER_WORD = new RegExp(
  "^(?:" + [
    "பூஜ்ஜிய", "பூஜ்ய", "சுழிய", "ஒன்று", "ஒன்றா", "ஒன்றே", "ஒன்றி", "ஒண்ணு", "ஒரு", "ஓரு", "ஓர்$", "ஓராயிர", "இரண்ட", "இரண்டு", "ரெண்ட",
    "இருபத", "இருபத்", "இருநூ", "இரட்ட", "இருமட", "மூன்று", "மூன்றா", "மூணு", "மூவாயிர", "மும்மட", "முப்பத", "முந்நூ", "முன்னூ",
    "நான்கு", "நான்கா", "நாலு", "நாலா", "நாற்ப", "நானூ", "ஐந்து", "ஐந்தா", "அஞ்சு", "ஐந்நூ", "ஐநூ", "ஐம்ப", "ஐயாயிர",
    "ஆறு", "ஆறா", "அறுப", "அறுநூ", "ஏழு", "ஏழா", "எழுப", "எழுநூ", "எட்டு", "எட்டா", "எண்ப", "எண்ணூ", "ஒன்ப", "ஒம்ப", "தொண்ணூ", "தொள்ளா",
    "பத்து", "பத்தா", "பத்தொ", "பத்தே", "பதின", "பதினொ", "பதிமூ", "பன்னிர", "பன்னெ", "பனிரெ", "நூறு", "நூறா", "நூற்ற", "நூத்த",
    "ஆயிர", "லட்ச", "இலட்ச", "கோடி", "பாதி", "அரை", "கால்$", "முக்கால்",
  ].join("|") + ")|ாயிர(?:ம்|த்து)|நூ(?:று|ற்று)$|[ொெ]ன்று$", "u",
);

/** Law, loss, auction and refusal are never the model's to state; the only legal sentence is a placeholder. */
export const CLAIM = /சட்ட|விதிமுறை|உரிமை|இழ|பறி|ஏல|விற்|அபராத|தண்ட|முடியாது|முடியாம|கிடைக்காது|தர மாட்டா|போய்விடும்/u;
export const UNIT_WORD = /ரூபாய்|ரூபா|பைசா|காசு|₹|சதவீத|விழுக்காடு|%/u;

/** What a sentence must say for its placeholder to mean what we computed. The label comes before the amount. */
const ABOUT: Partial<Record<Placeholder, RegExp>> = {
  INTEREST: /^(?=.*வரை).*வட்டி[^{]*\{INTEREST/u, TOTAL: /மொத்த[^{]*\{TOTAL/u, DEADLINE: /கடைசி[^{]*\{DEADLINE/u, DAYS_LEFT: /இன்னும்|மீதி|உள்ளது|உள்ளன|இருக்/u,
  NEXT_SLAB_DATE: /விகித/u, PAY_BY: /கட்ட|செலுத்/u, SAVE: /மிச்ச|சேமி|சேமிக்/u,
};

export type Checked = { ok: true; sentences: string[] } | { ok: false; reason: Rejection };

export function checkSentences(name: ExplainCase, raw: unknown): Checked {
  const reject = (reason: Rejection): Checked => ({ ok: false, reason });
  if (!Array.isArray(raw) || !raw.every((s) => typeof s === "string")) return reject("wrong_shape");
  // Tested before clean(), which turns Tamil numerals into Western ones, and again after it.
  const withoutNames = (s: string) => s.replace(/\{[^{}]*\}/g, " ");
  if (raw.some((s) => /\p{N}/u.test(withoutNames(s)))) return reject("has_digit");
  const sentences = raw.map((s: string) => clean(s).replace(/\{ ?(\w+) ?\}/g, "{$1}").replace(/ ([.,;!?])/g, "$1")).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`));
  const all = sentences.join(" ");

  const used = placeholders(all);
  if (used.some((p) => !(REQUIRED[name] as string[]).includes(p))) return reject("unknown_placeholder");
  if (REQUIRED[name].some((p) => !used.includes(p))) return reject("missing_placeholder");

  const words = withoutNames(all).split(/[^\p{Script=Tamil}]+/u);
  if (words.some((w) => NUMBER_WORD.test(w))) return reject("has_number_word");
  const plain = withoutNames(all);
  // Which days a rate covers, or that it is not clear, changes what is owed. It must be said.
  const MUST_SAY: Partial<Record<ExplainCase, RegExp>> = { letter_next: /முழு[^{]*\{NEXT_RATE/u, letter_next_new_days: /மட்டு[^{]*\{NEXT_RATE/u, letter_unclear: /தெளிவாக இல்லை/u };
  if (MUST_SAY[name] && !MUST_SAY[name].test(all)) return reject("placeholder_misused");
  // Anything but Tamil letters and simple punctuation, including stray braces and Latin letters.
  if (/[^\p{Script=Tamil}\s.,;:!?'"“”‘’()-]/u.test(plain) || UNIT_WORD.test(plain)) return reject("not_plain_tamil");
  if (CLAIM.test(plain)) return reject("forbidden_claim");

  if (new Set(used).size !== used.length) return reject("placeholder_misused");
  // The date must be described as passed exactly when it has.
  if (/முடிந்து|கடந்து|தாண்டி/u.test(plain) !== (name === "ticket_past")) return reject("placeholder_misused");
  if (/\{DAYS_LEFT\} ?(?:நாள்|நாட்கள்|நாளில்|நாட்களில்|அன்று|மணி)/u.test(all)) return reject("placeholder_misused"); // it already says days
  for (const s of sentences) {
    const here = placeholders(s) as Placeholder[];
    const glued = /[\p{L}\p{M}]\{|\}[\p{L}\p{M}{-]/u.test(s); // a case ending would not join a filled-in value
    const both = here.includes("INTEREST") && here.includes("TOTAL"); // so the two can never be swapped
    if (glued || both || here.some((p) => ABOUT[p] && !ABOUT[p].test(s))) return reject("placeholder_misused");
    // The saving belongs to paying on PAY_BY. With the other date it would say the opposite.
    if (here.includes("SAVE") !== here.includes("PAY_BY") || (here.includes("SAVE") && here.includes("NEXT_SLAB_DATE"))) return reject("placeholder_misused");
    if (/அன்று[.!?]$/u.test(s)) return reject("placeholder_misused"); // "on that date" and then nothing
    if (here.includes("INTEREST") && /மொத்த/u.test(s)) return reject("placeholder_misused");
    if (here.includes("STILL_REDEEMABLE") && !/^\{STILL_REDEEMABLE\}[.!]$/.test(s)) return reject("placeholder_misused");
  }
  if (sentences.length < 3 || sentences.length > 4 || sentences.some((s) => s.length > 200 || /[.!?]\s/.test(s))) return reject("wrong_shape");
  return { ok: true, sentences };
}

/** What the phone sends to be worded: the case, and amounts and dates as shown. Never a name or number. */
export function explainBody({ case: name, values }: Explanation) {
  const facts = Object.entries(values).filter(([p]) => p !== "STILL_REDEEMABLE").map(([p, v]) => [p, v.shown]);
  return { case: name, facts: Object.fromEntries(facts) as Partial<Record<Placeholder, string>> };
}

// ---- what each play button says ----

/** One line on what waiting costs, for the screen or the voice. */
export function stepLine(step: NextStep, lang: "ta" | "en", as: keyof Value = "shown"): string {
  const name: StepCase = step.kind === "daily" ? "per_month" : step.daysUntil === 1 ? "pay_today" : "pay_by";
  const values: Explanation["values"] = step.kind === "daily"
    ? { PER_30_DAYS: rupees(step.per30DaysPaise) }
    : { SAVE: rupees(step.savingPaise), PAY_BY: { shown: formatDate(step.payBy, lang), spoken: spokenDate(step.payBy) } };
  return fillIn([STEP_LINES[name][lang]], { values }, as);
}

/** A bank or finance company loan that was read as a pawn ticket. */
export const isCompany = (result: Result): boolean => result.kind === "pawn_ticket" && result.window === null;

/** The law behind "after that the shop may auction". Null unless the last date is close and the row is verified. */
export const auctionLaw = (result: Result, laws: readonly LawRow[] = LAWS): LawRow | null =>
  (result.kind === "pawn_ticket" && result.window?.status === "CLOSE" && laws.find((r) => r.id === "act-12-1" && r.verified)) || null;

/**
 * What to do about waiting. "Every month you wait" would sound like time to spare once the last
 * date is close or past, so a close date is named instead, and a past one has its own lines.
 */
export function waitingLines(result: Result, lang: "ta" | "en", as: keyof Value = "shown"): string[] {
  const { step } = result;
  const open = result.kind === "gold_loan_letter" || !result.window || result.window.status === "OPEN";
  if (result.kind === "gold_loan_letter" && !result.interest.basis) return [UNCLEAR[lang]];
  const lines = step && (open || step.kind === "date") ? [stepLine(step, lang, as)] : [];
  if (result.kind === "pawn_ticket" && result.window && auctionLaw(result)) {
    const { deadline } = result.window;
    const values = { DEADLINE: { shown: formatDate(deadline, lang), spoken: spokenDate(deadline) } };
    lines.push(fillIn([STEP_LINES.before_deadline[lang]], { values }, as));
  }
  return lines;
}

/** What the card's play button says, always in Tamil: the deadline of a pawn ticket, and what waiting costs. */
export function cardSpeech(result: Result): string | null {
  const step = waitingLines(result, "ta", "spoken");
  if (result.kind === "gold_loan_letter") return step[0] ?? null;
  if (!result.window) return [...step, COMPANY_LOAN_SPOKEN].join(" ");
  const explanation = explanationFor(result);
  if (!explanation) return null;
  const window = templateSentences(explanation.case).filter((s) => /\{(?:DEADLINE|DAYS_LEFT|STILL_REDEEMABLE)\}/.test(s));
  const deadline = fillIn(window, explanation, "spoken");
  return (result.window.status === "OPEN" ? [...step, deadline] : [deadline, ...step]).join(" ");
}

/** The summary at the top of a result, always in Tamil. A letter's template already says what waiting costs. */
export function resultSummary(result: Result, as: keyof Value): string | null {
  if (isCompany(result)) {
    const values = { INTEREST: rupees(result.interest.interestPaise), TOTAL: rupees(result.interest.totalPaise) };
    return [fillIn([INTEREST.ta, TOTAL.ta], { values }, as), as === "spoken" ? COMPANY_LOAN_SPOKEN : COMPANY_LOAN.ta, ...waitingLines(result, "ta", as)].join(" ");
  }
  const explanation = explanationFor(result);
  if (!explanation) return null;
  // The template has just named the last date, so the auction line does not name it again.
  const auction = auctionLaw(result) ? [STEP_LINES.after_deadline.ta] : [];
  const waiting = result.kind === "pawn_ticket" ? [...auction, ...waitingLines(result, "ta", as).slice(0, auction.length ? -1 : undefined)] : [];
  return [fillIn(templateSentences(explanation.case), explanation, as), ...waiting].join(" ");
}

/**
 * The same summary in English sentences, for translation. After the last date, the law that the jewel
 * can still be redeemed is not one of them: that row is quoted in its original words. Null as above.
 */
export function summaryLines(result: Result): { lines: Line[]; law: LawRow | null } | null {
  const { interest, step } = result;
  const start = [line("interest", { AMOUNT: interest.interestPaise }), line("total", { AMOUNT: interest.totalPaise })];
  const waits = step?.kind === "daily" ? line("perMonth", { AMOUNT: step.per30DaysPaise }) : step && line(step.daysUntil === 1 ? "payOn" : "payBy", { DATE: step.payBy, AMOUNT: step.savingPaise });
  if (result.kind === "pawn_ticket" && !result.window) return { lines: [...start, line("companyLoan"), line("companyTerms"), ...(waits ? [waits] : [])], law: null };
  if (!explanationFor(result)) return null;
  if (result.kind === "gold_loan_letter") {
    const { next, basis, slabIndex } = result.interest;
    if (!basis) return { lines: [...start, line("ruleUnclear")], law: null };
    if (!next) return { lines: [...start, line("topRate"), line("growsDaily")], law: null };
    if (!next.dearer) return { lines: [...start, line("nextRate", { DATE: next.starts })], law: null };
    const RATE = result.facts.slabs[slabIndex + 1]!;
    if (basis === "new_days") return { lines: [...start, line("higherRate", { DATE: next.starts }), line("thatRate", { RATE })], law: null };
    return { lines: [...start, line("payBy", { DATE: next.payBy, AMOUNT: next.savingPaise! }), line("wholePeriodRate", { DATE: next.payBy, RATE })], law: null };
  }
  if (!result.window) return null; // answered above
  const { deadline, daysLeft, status } = result.window;
  const waiting = waits && (step?.kind === "date" || status === "OPEN") ? [waits] : [];
  if (status === "PAST") return { lines: [line("deadlinePassed", { DATE: deadline }), ...start, line("askShop"), ...waiting], law: LAWS.find((r) => r.id === "act-11-2" && r.verified)! };
  const until = line(auctionLaw(result) ? "beforeDeadline" : "deadline", { DATE: deadline }); // the date once, with what follows it
  if (daysLeft === 0) return { lines: [...start, until, line("deadlineToday"), line("goNow"), ...waiting], law: null };
  return { lines: [...start, until, ...(status === "CLOSE" ? [line("onlyDaysLeft", { DAYS: daysLeft }), line("getReady")] : [line("daysLeft", { DAYS: daysLeft })]), ...waiting], law: null };
}

/** The things to know, with what the law says, always ending with the legal notice. Null when there are none. */
export function notesSpeech({ notes: { flags } }: Result): string | null {
  if (flags.length === 0) return null;
  return spokenText([...flags.flatMap((f) => [f.message.ta, ...f.laws.map((row) => row.plain_ta)]), LEGAL_NOTICE.ta].join(" "));
}
