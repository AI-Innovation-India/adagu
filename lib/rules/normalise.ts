/** Turns text printed on a document into exact values. Anything unclear is null, never a guess. */

export type RateUnit = "per_month" | "per_annum";

const MONTHS: string[][] = [
  ["january", "jan", "ஜனவரி", "ஜன"],
  ["february", "feb", "பிப்ரவரி", "பிப்", "பெப்ரவரி"],
  ["march", "mar", "மார்ச்", "மார்ச"],
  ["april", "apr", "ஏப்ரல்", "ஏப்"],
  ["may", "மே"],
  ["june", "jun", "ஜூன்", "ஜுன்"],
  ["july", "jul", "ஜூலை", "ஜுலை"],
  ["august", "aug", "ஆகஸ்ட்", "ஆகஸ்டு", "ஆக"],
  ["september", "sept", "sep", "செப்டம்பர்", "செப்டெம்பர்", "செப்"],
  ["october", "oct", "அக்டோபர்", "ஒக்டோபர்", "அக்"],
  ["november", "nov", "நவம்பர்", "நவ"],
  ["december", "dec", "டிசம்பர்", "டிச"],
];
const MONTH_NUMBER = new Map(MONTHS.flatMap((names, i) => names.map((n) => [n.normalize("NFC"), i + 1] as const)));

function clean(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0x0be6))
    .replace(/\s+/g, " ")
    .trim();
}

function iso(year: number, month: number, day: number): string | null {
  if (year < 100) year += 2000;
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? date.toISOString().slice(0, 10) : null;
}

/** Reads one date, day first as printed in India: 02/01/2026 is 2 January. */
export function parseIndianDate(text: string | null): string | null {
  if (text === null) return null;
  const s = clean(text).toLowerCase();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2}) ?[-/.] ?(\d{1,2}) ?[-/.] ?(\d{4}|\d{2})$/);
  if (m) return iso(Number(m[3]), Number(m[2]), Number(m[1]));
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[ \-/.,]*([\p{L}\p{M}]+)[ \-/.,]*(\d{4}|\d{2})$/u);
  if (m) {
    const month = MONTH_NUMBER.get(m[2]!);
    return month ? iso(Number(m[3]), month, Number(m[1])) : null;
  }
  m = s.match(/^([\p{L}\p{M}]+)[ .]*(\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/u);
  if (m) {
    const month = MONTH_NUMBER.get(m[1]!);
    return month ? iso(Number(m[3]), month, Number(m[2])) : null;
  }
  return null;
}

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
