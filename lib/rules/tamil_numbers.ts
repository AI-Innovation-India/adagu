/**
 * Whole numbers, rupees and dates as Tamil words, for the voice. Written out here so that how an
 * amount is read aloud is decided by tested code and never by the speech model.
 */
import { formatPaise } from "./interest";
import { isIsoDate, LONG_MONTHS } from "./dates";
import { halfWord } from "./number_words";

const UNDER_20 = [
  "பூஜ்ஜியம்", "ஒன்று", "இரண்டு", "மூன்று", "நான்கு", "ஐந்து", "ஆறு", "ஏழு", "எட்டு", "ஒன்பது",
  "பத்து", "பதினொன்று", "பன்னிரண்டு", "பதின்மூன்று", "பதினான்கு", "பதினைந்து", "பதினாறு", "பதினேழு", "பதினெட்டு", "பத்தொன்பது",
];
const TENS = ["", "", "இருபது", "முப்பது", "நாற்பது", "ஐம்பது", "அறுபது", "எழுபது", "எண்பது", "தொண்ணூறு"];
/** The form a ten takes before another number, without its final vowel. */
const TENS_JOIN = ["", "", "இருபத்த", "முப்பத்த", "நாற்பத்த", "ஐம்பத்த", "அறுபத்த", "எழுபத்த", "எண்பத்த", "தொண்ணூற்ற"];
const HUNDREDS = ["", "நூறு", "இருநூறு", "முந்நூறு", "நானூறு", "ஐநூறு", "அறுநூறு", "எழுநூறு", "எண்ணூறு", "தொள்ளாயிரம்"];
const VOWEL_SIGN: Record<string, string> = { ஒ: "ொ", இ: "ி", ஐ: "ை", ஆ: "ா", ஏ: "ே", எ: "ெ" };

function under100(n: number): string {
  if (n < 20) return UNDER_20[n]!;
  const [ten, one] = [Math.floor(n / 10), n % 10];
  if (one === 0) return TENS[ten]!;
  const next = UNDER_20[one]!;
  const sign = VOWEL_SIGN[next[0]!];
  return sign ? TENS_JOIN[ten]! + sign + next.slice(1) : `${TENS_JOIN[ten]}ு ${next}`;
}

/** Before another number: நூறு becomes நூற்று, ஆயிரம் becomes ஆயிரத்து, லட்சம் becomes லட்சத்து. */
const joining = (word: string) => word.replace(/று$/, "ற்று").replace(/ம்$/, "த்து").replace(/கோடி$/, "கோடியே");
const plus = (word: string, rest: number) => (rest === 0 ? word : `${joining(word)} ${tamilNumber(rest)}`);

/** Before a noun: ஒன்று becomes ஒரு, இருபத்தொன்று becomes இருபத்தொரு. */
const counting = (n: number) => tamilNumber(n).replace(/ன்று$/, (end, at: number, all: string) => (/[ஒொ]$/.test(all.slice(0, at)) ? "ரு" : end));

function thousands(n: number): string {
  if (n === 1) return "ஆயிரம்";
  if (n === 3) return "மூவாயிரம்";
  if (n === 5) return "ஐயாயிரம்";
  const word = under100(n);
  return /ொன்று$/.test(word) ? word.replace(/ொன்று$/, "ோராயிரம்") : word.replace(/ு$/, "ாயிரம்");
}

export function tamilNumber(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError("needs a whole number, zero or more");
  if (n < 100) return under100(n);
  if (n < 1000) return plus(HUNDREDS[Math.floor(n / 100)]!, n % 100);
  if (n < 1_00_000) return plus(thousands(Math.floor(n / 1000)), n % 1000);
  if (n < 1_00_00_000) return plus(`${counting(Math.floor(n / 1_00_000))} லட்சம்`, n % 1_00_000);
  return plus(`${counting(Math.floor(n / 1_00_00_000))} கோடி`, n % 1_00_00_000);
}

export function spokenRupees(paise: number): string {
  if (paise < 0) throw new RangeError("needs zero or more");
  const [rupees, rest] = formatPaise(paise).split(".").map(Number) as [number, number];
  const small = rest > 0 ? `${counting(rest)} பைசா` : "";
  if (rupees === 0 && small) return small;
  return [`${counting(rupees)} ரூபாய்`, small].filter(Boolean).join(" ");
}

/** 2027-01-09: "இரண்டாயிரத்து இருபத்தேழு ஜனவரி ஒன்பதாம் தேதி". */
export function spokenDate(date: string): string {
  if (!isIsoDate(date)) throw new RangeError("not a valid ISO date");
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return `${tamilNumber(y)} ${LONG_MONTHS.ta[m - 1]} ${tamilNumber(d).replace(/ு$/, "ாம்")} தேதி`;
}

export const spokenDays = (n: number) => `${counting(n)} ${n === 1 ? "நாள்" : "நாட்கள்"}`;

export const spokenMonths = (n: number) => `${counting(n)} மாசம்`;

/** A rate such as "1.25": "ஒன்று புள்ளி இரண்டு ஐந்து சதவீதம்", and "1.5": "ஒன்றரை சதவீதம்". */
export function spokenPercent(rate: string): string {
  const [whole = "", part] = rate.split(".");
  if (!/^\d{1,7}$/.test(whole) || (part !== undefined && !/^\d+$/.test(part))) throw new RangeError("needs a plain decimal");
  const said = halfWord(rate) ?? (part === undefined ? counting(Number(whole)) : `${tamilNumber(Number(whole))} புள்ளி ${[...part].map((d) => tamilNumber(Number(d))).join(" ")}`);
  return `${said} சதவீதம்`;
}

/** Our own finished text, with every amount and count in words. Each count in it stands before a noun. */
export const spokenText = (text: string) => text
  .replace(/₹([\d,]+)\.(\d{2})/g, (_, whole: string, paise: string) => spokenRupees(Number(whole.replaceAll(",", "") + paise)))
  .replace(/\d+/g, (n) => counting(Number(n)));
