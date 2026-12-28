/**
 * Hides personal numbers in text read from a photo: Aadhaar, PAN, mobile and long account-like numbers.
 * A loan field's own number, given in `keep`, stays. Used on the server, before anything reaches the phone.
 */
import { parseRupeesToPaise } from "./normalise";

export const MASK = "••••";

/** Tamil and Devanagari digits as plain ones, one for one, so that positions stay the same. */
const plain = (text: string) =>
  text.replace(/[௦-௯०-९]/g, (d) => String(d.charCodeAt(0) - (d >= "௦" ? 0x0be6 : 0x0966)));
const digits = (text: string) => plain(text).replace(/\D/g, "");

const JOIN = "[\\s\\u200b-\\u200d-]{1,3}";
/** Not the tail of a date or an amount, such as a date with amounts printed after it. */
const ALONE = "(?<![\\d]|\\d[.,/])";
const END = "(?![.,/]?\\d)";
const PATTERNS = [
  "(?<![A-Za-z\\d])[A-Za-z]{5}\\d{4}[A-Za-z](?![A-Za-z\\d])", // PAN
  `${ALONE}\\d{4}(?:${JOIN}\\d{4}){2,}(?:${JOIN}\\d{1,4})?${END}`, // Aadhaar and card-like groups of four
  `(?<!\\d)(?:\\+?91${JOIN}|0${JOIN})?[6-9]\\d{4}${JOIN}\\d{5}${END}`, // mobile, five and five
  `(?<!\\d)(?:\\+?91${JOIN}|0${JOIN})?[6-9]\\d{2}${JOIN}\\d{3}${JOIN}\\d{4}${END}`, // mobile, three, three and four
  "(?<!\\d)\\d{2,}(?:-\\d{2,})+(?!\\d)", // account or landline with hyphens; a date is too short, see below
  "\\+?\\d(?:[\\u200b-\\u200d]?\\d){8,}", // nine or more digits together: mobile, Aadhaar, account
].map((p) => new RegExp(p, "g"));
const SHORTEST = 9; // digits. 02-01-2026 has eight.

export interface Keep {
  /** Numbers of the loan itself, as printed. */
  numbers: string[];
  /** Amounts, which can stand side by side in a table row and look like a phone number. */
  amounts: string[];
}
const NOTHING: Keep = { numbers: [], amounts: [] };

export function maskText(text: string, { numbers, amounts }: Keep = NOTHING): string {
  const all = [...numbers, ...amounts].map(plain).filter((n) => n.trim());
  const rupees = amounts.map((a) => parseRupeesToPaise(a)).filter((p) => p !== null).map((p) => String(Math.floor(p / 100)));
  let out = text;
  for (const pattern of PATTERNS) {
    const seen = plain(out);
    const source = out;
    out = "";
    let from = 0;
    for (const found of seen.matchAll(pattern)) {
      const [start, end] = [found.index, found.index + found[0].length];
      const isPan = /^[A-Za-z]/.test(found[0]);
      const kept = (!isPan && digits(found[0]).length < SHORTEST)
        || all.some((n) => (!isPan && digits(n) === digits(found[0])) || covers(seen, n, start, end))
        || (/\s/.test(found[0]) && found[0].split(/\s+/).some((part) => rupees.includes(part)));
      if (kept) continue;
      out += source.slice(from, start) + MASK;
      from = end;
    }
    out += source.slice(from);
  }
  return out;
}

/** Whether `number` is written in the text over all of start to end, as "GL/2026/123456" is over its last part. */
function covers(text: string, number: string, start: number, end: number): boolean {
  for (let at = text.indexOf(number); at !== -1; at = text.indexOf(number, at + 1)) {
    if (at <= start && at + number.length >= end) return true;
  }
  return false;
}

const PERSONAL = /(aadha?ar|ஆதார்|\buid(ai)?\b|\bpan\b|mobile|\bmob\b|phone|\bph\b|\bcell\b|கைபேசி|தொலைபேசி|அலைபேசி|செல்|போன்|ஃபோன்)[^\d௦-௯]{0,12}$/iu;
/** The printed line calls the number an Aadhaar, PAN or phone number, so it was put in a loan field by mistake. */
export function isLabelledPersonal(value: string, line: string | null): boolean {
  const at = line === null ? -1 : line.indexOf(value);
  return at > 0 && PERSONAL.test(line!.slice(0, at));
}
