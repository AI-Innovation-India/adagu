/**
 * The sentence our voice agent says back: the four details it heard, the interest so far and the total.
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

/** `figures` is null when something has to be asked again. `today` is an ISO date in India. */
export function agentQuote(body: unknown, today: string): { answer: string; figures: Quote | null } {
  const again = (what: keyof typeof ASK_AGAIN) => ({ answer: ASK_AGAIN[what], figures: null });
  const sent = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const { pawn_date: date, rate_period: period } = sent;
  const principal = plainNumber(sent.principal), rate = plainNumber(sent.rate);

  if (typeof principal !== "number" || !Number.isInteger(principal)) return again("principal");
  if (principal < 1_000 || principal > 1_00_00_000) return again("principalRange");
  if (typeof date !== "string" || !isIsoDate(date)) return again("date");
  if (date > today) return again("dateFuture");
  if (date < "2000-01-01") return again("dateOld");
  // The number's own decimal text goes to the exact arithmetic, so the rate is never rounded.
  if (typeof rate !== "number" || !/^\d+(\.\d{1,4})?$/.test(String(rate))) return again(typeof rate === "number" ? "rateRange" : "rate");
  if (!isPeriod(period)) return again("period");
  const { least, most, unit, said } = RATES[period];
  if (rate < least || rate > most) return again("rateRange");

  const principalPaise = principal * 100;
  const worked = pawnInterest({ principalPaise, pawnDate: date, asOf: today, rate: String(rate), unit, convention: "annual_daily_365" });
  if (!worked.ok) throw new Error(worked.problem); // the checks above leave no way here
  const { daysElapsed, interestPaise, totalPaise } = worked;
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const heard = `${spokenRupees(principalPaise)}, ${said} ${spokenPercent(String(rate))}, ${LONG_MONTHS.ta[m - 1]} ${tamilNumber(d)} ${y} முதல்.`;
  const owed = `இன்று வரை வட்டி ${spokenRupees(interestPaise)}. இன்று கட்ட வேண்டிய மொத்தம் ${spokenRupees(totalPaise)}.`;
  return { answer: `${heard} ${owed} ${ESTIMATE}`, figures: { days: daysElapsed, interestPaise, totalPaise } };
}
