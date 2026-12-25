/** Calendar dates as ISO strings (YYYY-MM-DD). Today is never read here: callers pass the as-of date. */
import { clean } from "./text";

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

export const LONG_MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ta: ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"],
} as const;

/** With the month in words, so a day and month can never be mistaken for each other. */
export function formatDate(date: string, lang: "ta" | "en"): string {
  const [y, m, d] = parts(date);
  return `${d} ${LONG_MONTHS[lang][m - 1]} ${y}`;
}

const DAY_MS = 86_400_000;

function parts(date: string): [number, number, number] {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || iso(Number(m[1]), Number(m[2]), Number(m[3])) !== date) throw new RangeError("not a valid ISO date");
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function toUtc(date: string): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d);
}

export function isIsoDate(date: string): boolean {
  try {
    parts(date);
    return true;
  } catch {
    return false;
  }
}

/** Days from one date to another. The first day is not counted; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return (toUtc(to) - toUtc(from)) / DAY_MS;
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Same day of a later month, or that month's last day when it is shorter: 31 Jan + 1 is 28 or 29 Feb. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = parts(date);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Full calendar months from one date to another, and the days left over. `to` must not be earlier. */
export function monthsAndDays(from: string, to: string): { months: number; days: number } {
  const [y1, m1] = parts(from);
  const [y2, m2] = parts(to);
  let months = (y2 - y1) * 12 + (m2 - m1);
  // Always count from the start date, so a clamped month never shifts the ones after it.
  if (addMonths(from, months) > to) months -= 1;
  return { months, days: daysBetween(addMonths(from, months), to) };
}
