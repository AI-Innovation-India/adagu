/** Turns text printed on a document into exact values. Anything unclear is null, never a guess. */

import { clean } from "./text";

export type RateUnit = "per_month" | "per_annum";

/** Rupee text such as "₹ 28,500/-" or "Rs. 377.50" to whole paise. */
export function parseRupeesToPaise(text: string | null): number | null {
  if (text === null) return null;
  const s = clean(text)
    .replace(/(?:₹|\brs\b\.?|\binr\b|\brupees\b|ரூபாய்|ரூ\.?)/giu, "")
    .replace(/\/[-–—=]?\s*$/u, "")
    .replace(/[-–—]\s*$/u, "")
    .replace(/\s/g, "");
  const m = s.match(/^(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const paise = Number(m[1]!.replaceAll(",", "")) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

/** Rate number as an exact decimal string without trailing zeros: "13.50%" becomes "13.5". */
export function parseRateNumber(text: string | null): string | null {
  if (text === null) return null;
  const found = clean(text).match(/\d+(?:\.\d+)?/g);
  if (!found) return null;
  const values = new Set(found.map((n) => (n.includes(".") ? n.replace(/\.?0+$/, "") : n).replace(/^0+(?=\d)/, "")));
  return values.size === 1 ? [...values][0]! : null;
}

export function parseRateUnit(text: string | null): RateUnit | null {
  if (text === null) return null;
  const s = clean(text).toLowerCase();
  const month = /month|\bp\.? ?m\b|மாத/u.test(s);
  const year = /annum|annual|year|\bp\.? ?a\b|ஆண்டு|வருட/u.test(s);
  if (month === year) return null;
  return month ? "per_month" : "per_annum";
}

/** How long a loan runs. */
export interface Period {
  n: number;
  unit: "month" | "day";
}

/** "12 months", "1 year", "365 days" or "12 மாதம்". Undefined unless exactly one length is given. */
export function parsePeriod(text: string): Period | undefined {
  const m = clean(text).toLowerCase().match(/^(\d{1,4}) ?(months?|mths?|years?|yrs?|days?|மாத\S*|ஆண்டு\S*|வருட\S*|நாள்|நாட்கள்)?\.?(?: ?[/(].*)?$/u);
  if (!m) return undefined;
  const [n, word] = [Number(m[1]), m[2] ?? "month"];
  const unit = /^(?:day|நா)/u.test(word) ? "day" : "month";
  const period: Period = { n: /^(?:y|ஆண்|வரு)/u.test(word) ? n * 12 : n, unit };
  // Bilingual labels repeat the length; two different ones are not a length.
  const numbers = new Set(clean(text).match(/\d+/g));
  return numbers.size === 1 && isPeriod(period) ? period : undefined;
}
export const isPeriod = ({ n, unit }: Period) => Number.isSafeInteger(n) && n >= 1 && n <= (unit === "month" ? 120 : 3_660);

/**
 * Day limit of an interest slab: "90 days / 90 நாள்" is 90. The open-ended last slab
 * ("Above 180 days") has no limit. Undefined means the text could not be read.
 */
export function parseDayLimit(text: string | null): number | null | undefined {
  if (text === null) return undefined;
  const s = clean(text).toLowerCase();
  if (/above|after|beyond|more than|over|exceed|onwards|>|மேல்|பிறகு|பின்/u.test(s)) return null;
  const limits = new Set((s.match(/\d+/g) ?? []).map(Number));
  // A printed range such as "31 - 90 days" ends at its second number.
  const range = s.match(/^(\d+) ?(?:-|–|to) ?(\d+)\b/);
  if (range) return Number(range[2]);
  return limits.size === 1 ? [...limits][0] : undefined;
}
