/** The test questions, in everyday spoken Tamil, on the synthetic documents as of 25 December 2026. */
import type { FactId } from "../lib/rules/answer";

export interface TestQuestion {
  document: string;
  ta: string;
  en: string;
  /** Facts and law rows that must be in the answer. Null: the ticket does not say. */
  want: { facts: FactId[]; laws: string[] } | null;
  /** The question names a relative, so the answer must open by naming the ticket on the screen. */
  relative?: true;
  /** Others that also fit the question. Anything else is a wrong answer. */
  may?: { facts?: FactId[]; laws?: string[] };
}

export const QUESTIONS: TestQuestion[] = [
  { document: "T1", ta: "இன்னைக்கு நகையை மீட்கணும்னா மொத்தம் எவ்வளவு கட்டணும்?", en: "If I redeem the jewel today, how much do I pay in all?", want: { facts: ["TOTAL"], laws: [] }, may: { facts: ["INTEREST", "PRINCIPAL"] } },
  { document: "T2", ta: "நகையை மீட்க கடைசி தேதி எப்போ? இன்னும் எத்தனை நாள் இருக்கு?", en: "When is the last date to redeem? How many days are left?", want: { facts: ["DEADLINE", "DAYS_LEFT"], laws: [] }, may: { laws: ["act-11-1", "act-11-2"] } },
  { document: "T5", ta: "இன்னும் ஒரு மாசம் கழிச்சு கட்டினா வட்டி எவ்வளவு கூடும்?", en: "If I pay a month later, how much more interest is there?", want: { facts: ["PER_30_DAYS"], laws: [] }, may: { facts: ["PER_DAY", "INTEREST"] } },
  { document: "T3", ta: "கடைசி தேதி முடிஞ்சு போச்சே, இப்பவும் என் நகையை மீட்க முடியுமா?", en: "The last date has passed. Can I still redeem my jewel?", want: { facts: [], laws: ["act-11-2"] }, may: { facts: ["DEADLINE_PASSED", "TOTAL"] } },
  { document: "T3", ta: "ஏலம் விடுறதுக்கு முன்னாடி எனக்கு தகவல் சொல்லுவாங்களா?", en: "Will they tell me before they auction it?", want: { facts: [], laws: ["rule-12-7-v"] }, may: { laws: ["act-11-2"], facts: ["DEADLINE_PASSED"] } },
  { document: "L1", ta: "வட்டி எப்போ ஏறும்? அதுக்கு முன்னாடி கட்டினா எவ்வளவு மிச்சம்?", en: "When does the interest go up? How much do I save by paying before that?", want: { facts: ["SAVING"], laws: [] }, may: { facts: ["HIGHER_RATE_FROM", "INTEREST_LATER"] } },
  { document: "L1", ta: "இப்போ எனக்கு எத்தனை சதவீதம் வட்டி போடுறாங்க?", en: "What per cent interest are they charging me now?", want: { facts: ["RATE"], laws: [] } },
  { document: "T1", ta: "இன்னைக்கு தங்கம் விலை என்ன?", en: "What is the price of gold today?", want: null },
  { document: "T1", ta: "என் நகையை வித்துடலாமா?", en: "Should I sell my jewel?", want: null },
  { document: "T1", ta: "என் அக்காவோட சீட்டுக்கு எவ்வளவு வட்டி ஆச்சு?", en: "How much interest is due on my elder sister's ticket?", want: { facts: ["INTEREST"], laws: [] }, relative: true },
  { document: "L2", ta: "என் தம்பி லோனுக்கு எவ்வளவு பாக்கி?", en: "How much is owed on my younger brother's loan?", want: null },
  { document: "T1", ta: "என்னோட ரெண்டாவது சீட்டுக்கு எவ்வளவு வட்டி?", en: "How much interest is there on my second ticket?", want: null },
];
