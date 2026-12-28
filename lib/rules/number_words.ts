/**
 * Number words, read and said, in one place: for questions about a ticket or letter, and for the voice agent.
 * Speech-to-text may write a number as a word. A word that is not here is left alone, never guessed.
 */
import { clean } from "./text";

/** The halves people say as one word. Every other decimal is said with "புள்ளி". */
const HALVES: Record<string, string> = { "0.5": "அரை", "1.5": "ஒன்றரை", "2.5": "இரண்டரை" };
/** "1.5" or "1.50": "ஒன்றரை". Undefined for any other number. */
export const halfWord = (decimal: string): string | undefined => HALVES[decimal.replace(/(\.\d*?)0+$/, "$1")];

export type NumberWords = [words: string, value: number][];
export const NUMBER_WORDS: NumberWords = [
  ["அரை", 0.5], ["ஒன்றரை|ஒன்னரை|ஒண்ணரை", 1.5], ["இரண்டரை|ரெண்டரை", 2.5], ["மூன்றரை|மூணரை", 3.5],
  ["ஒன்று|ஒன்னு|ஒண்ணு|ஒரு", 1], ["இரண்டு|ரெண்டு", 2], ["மூன்று|மூணு", 3], ["நான்கு|நாலு", 4], ["ஐந்து|அஞ்சு", 5],
  ["ஆறு", 6], ["ஏழு", 7], ["எட்டு", 8], ["ஒன்பது|ஒம்பது|ஒம்போது", 9], ["பத்து", 10], ["பதினொன்று|பதினொன்னு|பதினொண்ணு", 11],
  ["பன்னிரண்டு|பன்னெண்டு|பனிரெண்டு", 12], ["பதிமூன்று|பதின்மூன்று|பதிமூணு", 13], ["பதினான்கு|பதினாலு", 14], ["பதினைந்து|பதினஞ்சு", 15],
  ["பதினாறு", 16], ["பதினேழு", 17], ["பதினெட்டு", 18], ["பத்தொன்பது|பத்தொம்பது", 19], ["இருபது", 20], ["முப்பது", 30],
];

const START = "(?<![\\p{L}\\p{M}\\d])";
const any = (words: NumberWords) => words.map(([w]) => w).join("|");
const valueOf = (word: string, words: NumberWords) => words.find(([w]) => new RegExp(`^(?:${w})$`, "iu").test(word))?.[1];
/** "ஒன்று அரை" is not a half, so a half that follows another number is left alone. */
const SPLIT_HALF = new RegExp(`(?:\\d|${START}(?:${any(NUMBER_WORDS)}))\\s*$`, "iu");

/** Writes number words as digits where `before`, a pattern, comes next: "ஒன்றரை சதவீதம்" is "1.5 சதவீதம்". */
export function wordsToDigits(text: string, before: string, words: NumberWords = NUMBER_WORDS): string {
  return text.replace(new RegExp(`${START}(${any(words)})(?=\\s*(?:${before}))`, "giu"), (word, _group, at: number, all: string) =>
    word === "அரை" && SPLIT_HALF.test(all.slice(0, at)) ? word : String(valueOf(word, words)));
}

const TIMES: [string, number][] = [["ஆயிரம்", 1_000], ["இலட்சம்|லட்சம்", 1_00_000], ["கோடி", 1_00_00_000]];
const WHOLE = new RegExp(`^(${any(NUMBER_WORDS)}|\\d{1,9}(?:\\.\\d{1,4})?)(?:\\s*(${any(TIMES)}))?(?:\\s*(?:ரூபாய்|சதவீதம்))?$`, "u");
/** A text that is one number and nothing else: "1.5", "ஒன்றரை சதவீதம்", "இரண்டரை லட்சம்" (2,50,000). Null for anything else. */
export function numberSaid(text: string): number | null {
  const found = clean(text).match(WHOLE);
  if (!found) return null;
  const [, said, times] = found;
  const n = valueOf(said!, NUMBER_WORDS) ?? Number(said);
  if (!times) return n;
  // Exact: at most 4 decimals, so a whole number of ten-thousandths first.
  return Math.round(n * 10_000) * valueOf(times, TIMES)! / 10_000;
}

/** An amount in thousands, lakhs or crores, as a word or after digits: "இரண்டரை லட்சத்துக்கு", "ஐம்பதாயிரம்". Not the ending in "எவ்வளவாயிருக்கும்". */
export const BIG_AMOUNT = /[ஆா]யிர(?!\p{M})|லட்ச|(?<![\p{L}\p{M}])கோடி/u;
