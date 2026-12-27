/**
 * The two sentences our voice agent says: the four details it heard, to be confirmed, and then the interest so far and the total.
 * Simple interest by the day, 365 days to a year; a monthly rate counts 12 times. A missing detail is asked for, never filled in.
 */
import { isIsoDate, LONG_MONTHS } from "./dates";
import { pawnInterest } from "./pawn";
import { spokenPercent, spokenRupees, tamilNumber } from "./tamil_numbers";

export const ASK_AGAIN = {
  principal: "கடன் தொகை எவ்வளவு என்று மீண்டும் சொல்லுங்கள்.",
  principalRange: "கடன் தொகை ஆயிரம் ரூபாயிலிருந்து ஒரு கோடி ரூபாய்க்குள் இருக்க வேண்டும். தொகையை மீண்டும் சொல்லுங்கள்.",
  date: "அடகு வைத்த தேதியை, நாள், மாதம், வருஷத்தோடு மீண்டும் சொல்லுங்கள்.",
  dateFuture: "அடகு வைத்த தேதி இன்றைக்குப் பிறகு இருக்க முடியாது. தேதியை மீண்டும் சொல்லுங்கள்.",
  dateOld: "அடகு வைத்த தேதி இரண்டாயிரமாவது வருஷத்துக்கு முன்பு உள்ளது. தேதியை மீண்டும் சொல்லுங்கள்.",
  rate: "வட்டி எத்தனை சதவீதம் என்று மீண்டும் சொல்லுங்கள்.",
  rateRange: "தயவுசெய்து வட்டி விகிதத்தை சரிபார்க்கவும்",
  period: "அந்த வட்டி மாசத்துக்கா, வருஷத்துக்கா என்று சொல்லுங்கள்.",
} as const;
const ESTIMATE = "இது ஒரு மதிப்பீடு மட்டும். கடையின் விதிகள் மாறலாம். உங்கள் சீட்டை adagu-வில் ஸ்கேன் செய்யுங்கள்.";

const RATES = { month: { least: 0.1, most: 5, unit: "per_month", said: "மாசத்துக்கு" }, year: { least: 1, most: 60, unit: "per_annum", said: "வருஷத்துக்கு" } } as const;
const isPeriod = (value: unknown): value is keyof typeof RATES => value === "month" || value === "year";

/** The voice agent may send a number as text ("50000", "50000.0", "1.5"). Plain digits only; anything else is left as it came and asked for again. */
const plainNumber = (value: unknown): unknown => typeof value === "string" && /^\d{1,9}(\.\d{1,4})?$/.test(value.trim()) ? Number(value) : value;

export interface Quote { days: number; interestPaise: number; totalPaise: number }

interface Details { principal: number; date: string; rate: number; period: keyof typeof RATES }

/** The four details, or which one to ask for again. Both sentences go through these same checks. */
function details(body: unknown, today: string): Details | keyof typeof ASK_AGAIN {
  const sent = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const { pawn_date: date, rate_period: period } = sent;
  const principal = plainNumber(sent.principal), rate = plainNumber(sent.rate);

  if (typeof principal !== "number" || !Number.isInteger(principal)) return "principal";
  if (principal < 1_000 || principal > 1_00_00_000) return "principalRange";
  if (typeof date !== "string" || !isIsoDate(date)) return "date";
  if (date > today) return "dateFuture";
  if (date < "2000-01-01") return "dateOld";
  // The number's own decimal text goes to the exact arithmetic, so the rate is never rounded.
  if (typeof rate !== "number" || !/^\d+(\.\d{1,4})?$/.test(String(rate))) return typeof rate === "number" ? "rateRange" : "rate";
  if (!isPeriod(period)) return "period";
  const { least, most } = RATES[period];
  if (rate < least || rate > most) return "rateRange";
  return { principal, date, rate, period };
}

/** The halves people say as one word. Every other decimal is said with "புள்ளி". */
const HALVES: Record<string, string> = { "0.5": "அரை", "1.5": "ஒன்றரை", "2.5": "இரண்டரை" };
function saidRate({ rate, period }: Details): string {
  const half = HALVES[String(rate)];
  return `${RATES[period].said} ${half ? `${half} சதவீதம்` : spokenPercent(String(rate))}`;
}
function saidDate({ date }: Details): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return `${LONG_MONTHS.ta[m - 1]} ${tamilNumber(d)} ${y}`;
}

/** What the agent repeats before the caller says yes, so the model never words an amount, a date or a rate itself. */
export function agentReadBack(body: unknown, today: string): string {
  const heard = details(body, today);
  if (typeof heard === "string") return ASK_AGAIN[heard];
  return `நீங்கள் சொன்னது: ${spokenRupees(heard.principal * 100)}, ${saidDate(heard)}, ${saidRate(heard)}. சரியா?`;
}

/** `figures` is null when something has to be asked again. `today` is an ISO date in India. */
export function agentQuote(body: unknown, today: string): { answer: string; figures: Quote | null } {
  const heard = details(body, today);
  if (typeof heard === "string") return { answer: ASK_AGAIN[heard], figures: null };
  const { principal, date, rate, period } = heard;
  const principalPaise = principal * 100;
  const worked = pawnInterest({ principalPaise, pawnDate: date, asOf: today, rate: String(rate), unit: RATES[period].unit, convention: "annual_daily_365" });
  if (!worked.ok) throw new Error(worked.problem); // the checks above leave no way here
  const { daysElapsed, interestPaise, totalPaise } = worked;
  const from = `${spokenRupees(principalPaise)}, ${saidRate(heard)}, ${saidDate(heard)} முதல்.`;
  const owed = `இன்று வரை வட்டி ${spokenRupees(interestPaise)}. இன்று கட்ட வேண்டிய மொத்தம் ${spokenRupees(totalPaise)}.`;
  return { answer: `${from} ${owed} ${ESTIMATE}`, figures: { days: daysElapsed, interestPaise, totalPaise } };
}
