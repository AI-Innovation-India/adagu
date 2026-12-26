/** The check on a sentence from the paper that Mayura has just translated. Its numbers belong to the sentence, so they must all still be there. */
import type { TranslatedLang } from "./translated";

export type TermLang = "ta" | TranslatedLang;
export const TERM_LANGS: readonly TermLang[] = ["ta", "hi", "te", "kn", "ml", "bn", "mr", "gu", "or", "pa"];
/** Mayura takes at most this many characters. A longer clause is not cut: it is only shown as printed. */
export const MOST_TERM = 1000;

const LETTERS: Record<TermLang, RegExp> = {
  ta: /\p{Script=Tamil}/u, hi: /\p{Script=Devanagari}/u, mr: /\p{Script=Devanagari}/u, te: /\p{Script=Telugu}/u, kn: /\p{Script=Kannada}/u,
  ml: /\p{Script=Malayalam}/u, bn: /\p{Script=Bengali}/u, gu: /\p{Script=Gujarati}/u, or: /\p{Script=Oriya}/u, pa: /\p{Script=Gurmukhi}/u,
};

/** The language to translate from, or null when there is nothing to do: no words, too long, or already in that language. */
export function termSource(text: string, to: TermLang): "ta" | "en" | null {
  if (text.length > MOST_TERM || !/\p{L}/u.test(text)) return null;
  const from = LETTERS.ta.test(text) ? "ta" : "en";
  return from === to ? null : from;
}

/** "24% p.a." as "24% per annum", so that no English letters are left over. "p.m." only after a per cent sign, as it is also a time. */
export function writeOut(text: string): string {
  // The last full stop may end the sentence too.
  const as = (words: string) => (found: string, at: number, all: string) => words + (/^(\s+\p{Lu}|\s*$)/u.test(all.slice(at + found.length)) ? "." : "");
  return text.replace(/\b[Pp]\.\s?[Aa]\b\.?/g, as("per annum")).replace(/(?<=%\s*)[Pp]\.\s?[Mm]\b\.?/g, as("per month"));
}

/** Every number, in any script's digits, without the commas in it: 1,00,000 and १,००,००० are the same. */
function numbers(text: string): string {
  // Each script has its ten digits together, zero first.
  const plain = text.replace(/\p{Nd}/gu, (d) => {
    let zero = d.codePointAt(0)!;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && d.codePointAt(0)! - zero < 9) zero--;
    return String(d.codePointAt(0)! - zero);
  }).replace(/(?<=\d),(?=\d)/g, "");
  return (plain.match(/\d+(?:\.\d+)?/g) ?? []).sort().join(" ");
}

export type TermFault = "empty" | "changed_number" | "other_script";
/** Null when it has the same numbers as the printed sentence, and only the letters of its own language. */
export function checkTerm(source: string, text: string, to: TermLang): TermFault | null {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return "empty";
  if (numbers(source) !== numbers(text)) return "changed_number";
  return letters.every((letter) => LETTERS[to].test(letter)) ? null : "other_script";
}
