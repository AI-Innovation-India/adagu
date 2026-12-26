/**
 * "bank-la 9% na evvalavu?": what this loan would cost at a rate quoted elsewhere. Decided and answered on
 * the phone by lib/rules/compare.ts, so neither the question nor the rate is sent anywhere.
 */
import type { Answer } from "../rules/answer";
import { comparisonAnswer, plainAnswer, quotedRate } from "../rules/compare";
import type { RateUnit } from "../rules/normalise";
import { clean } from "../rules/text";
import { line as en } from "../rules/translated";
import type { Result } from "./result";
import { COMPARE, ON_SCREEN } from "./strings";
import { whoseTicket } from "./whose";

/** Numbers that speech-to-text may write as words. A word it does not know leaves the question to the model. */
export const ONES: [string, number][] = [
  ["ஒன்றரை|ஒன்னரை|ஒண்ணரை", 1.5], ["இரண்டரை|ரெண்டரை", 2.5], ["மூன்றரை|மூணரை", 3.5],
  ["ஒன்று|ஒன்னு|ஒண்ணு|ஒரு", 1], ["இரண்டு|ரெண்டு", 2], ["மூன்று|மூணு", 3], ["நான்கு|நாலு", 4], ["ஐந்து|அஞ்சு", 5],
  ["ஆறு", 6], ["ஏழு", 7], ["எட்டு", 8], ["ஒன்பது|ஒம்பது|ஒம்போது", 9], ["பத்து", 10], ["பதினொன்று|பதினொன்னு|பதினொண்ணு", 11],
  ["பன்னிரண்டு|பன்னெண்டு|பனிரெண்டு", 12], ["பதிமூன்று|பதின்மூன்று|பதிமூணு", 13], ["பதினான்கு|பதினாலு", 14], ["பதினைந்து|பதினஞ்சு", 15],
  ["பதினாறு", 16], ["பதினேழு", 17], ["பதினெட்டு", 18], ["பத்தொன்பது|பத்தொம்பது", 19], ["இருபது", 20], ["முப்பது", 30],
];
const WORD = new RegExp(`(?<![\\p{L}\\p{M}])(${ONES.map(([w]) => w).join("|")})(?=\\s*(?:சதவ|பர்ச|பெர்ச|per\\s?cent))`, "giu");
const digits = (text: string) => text.replace(WORD, (word) => String(ONES.find(([w]) => w.split("|").includes(word))![1]));

const PERCENT = "(?:%|சதவீத|சதவிகித|சதவித|சதவிகத|பர்ச|பெர்ச|per\\s?cent|percent)";
const RATE = new RegExp(`(?<![\\d.,])(\\d*\\.?\\d+)\\s*${PERCENT}`, "giu");
/** "9%-னா", "9 சதவீதம்னா", "9% na", "if it is 9%". */
const SUPPOSE = new RegExp(`${PERCENT}[^\\s,.?!]*?\\s*-?\\s*(?:(?:ன்)?னா(?![\\p{L}\\p{M}])|(?:வட்டி\\s*)?(?:என்றா|இருந்தா|இருந்திருந்தா)|(?:i?n)?na\\b)|\\bif\\b[^?]*${PERCENT}|\\bat\\s+\\d*\\.?\\d+\\s*${PERCENT}`, "iu");
const ELSEWHERE_WORD = "வேற\\S*|வேறு\\S*|வேறொ\\S*|மற்ற\\S*|மத்த\\S*|\\b(?:an)?other\\b|\\bdifferent\\b|\\bvera\\b|\\bveru\\b";
const ELSEWHERE = new RegExp(`${ELSEWHERE_WORD}|வங்கி|பேங்க|பாங்க|பேங்|\\bbank|\\belsewhere|\\bsomewhere`, "iu");
const ASKS = /எவ்வள|எவ்ளோ|எவ்ளவு|எத்தனை|மிச்ச|வித்தியாச|குறை|கொறை|கம்மி|லாப|ஒப்பிட|மாத்த|மாற்ற|\be(?:vv?al?avu|vlo|vvlo|valo)\b|how much|\bsav|cheaper|\bless\b|difference|compar|switch|\bmove\b/iu;

/** Another question altogether: the law, other days, another amount, a range of rates. */
const NOT_THIS = [
  /சட்ட|அதிகபட்ச|\blaw|\blegal|\bmaximum\b/iu,
  /அடுத்த|\bnext\b|\blater\b|கழிச்சு|கழித்து/iu,
  /(?<![\d.])(?!1\s)\d+\s*(?:மாச|மாத|நாள|நாட்|வருஷ|வருட|ஆண்டு|days?\b|months?\b|years?\b)/iu,
  /₹\s*\d|\brs\.?\s*\d|\d\s*(?:ரூபா|rs\b|rupees?\b|lakhs?\b|லட்ச|ஆயிர)/iu,
  /\d\s*(?:-|–|to|முதல்)\s*\d*\.?\d+\s*(?:%|சத|per)/iu,
];
const MONTH = /மாச|மாத|\bmonth|\bma+[sdt]h?am|\bmas[ao]/iu;
const YEAR = /ஆண்டு|வருஷ|வருட|\byear|\bannual|\bannum|\bvaru[sd]h?am|\bp\.?\s?a\b/iu;

/** Undefined when it is not this kind of question. Null when it is about a ticket that is not on the screen. */
export function compareQuestion(question: string, result: Result): Answer | null | undefined {
  const text = digits(clean(question));
  const rates = [...text.matchAll(RATE)];
  if (rates.length !== 1 || NOT_THIS.some((other) => other.test(text))) return undefined;
  if (!SUPPOSE.test(text) && !(ELSEWHERE.test(text) && ASKS.test(text))) return undefined;
  // "வேற கடை" here is the other lender, not another ticket.
  const whose = whoseTicket(text.replace(new RegExp(ELSEWHERE_WORD, "giu"), " "));
  if (whose === "different_ticket") return null;

  const [typed, month, year] = [rates[0]![1]!, MONTH.test(text), YEAR.test(text)];
  const [monthly, yearly] = [quotedRate(typed, "per_month"), quotedRate(typed, "per_annum")];
  // With no unit said, a rate too high to be monthly can only be yearly. Any other could be either, so ask.
  const unit: RateUnit | null = month !== year ? (month ? "per_month" : "per_annum") : !monthly && !month ? "per_annum" : null;
  if (!monthly && !yearly) return plainAnswer(COMPARE.badRateSaid.ta, [en("compareBadRate")]);
  if (!unit) return plainAnswer(COMPARE.whichUnit.ta, [en("compareWhichUnit")]);
  const quote = unit === "per_month" ? monthly : yearly;
  if (!quote) return plainAnswer(COMPARE.badRateSaid.ta, [en("compareBadRate")]);
  return comparisonAnswer(result, quote, whose === "relative" ? `${ON_SCREEN[result.kind]}, ` : "");
}
