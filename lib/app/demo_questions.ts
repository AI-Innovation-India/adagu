/** Questions on two samples with the answers Sarvam really gave, made by scripts/demo_questions.ts. */
import saved from "../../data/samples/demo/questions.json";
import type { Reply } from "../rules/answer";
import type { Rate } from "../rules/interest";

export interface SavedQuestion {
  ta: string;
  en: string;
  /** Null: Sarvam found that the ticket does not say. */
  reply: Reply | null;
  /** The answer as it read when it was saved, figures included. */
  shown: string;
  spoken: string;
  audio: string;
}
const documents = saved.documents as unknown as Record<string, SavedQuestion[]>;

/** A made-up rate for one sample, so a comparison is one tap away. No real lender's, and never on a real result. */
const EXAMPLE_RATE: Record<string, Rate> = { L3: { rate: "9", unit: "per_annum" } };
export const exampleRate = (id: string): Rate | undefined => EXAMPLE_RATE[id];

export const savedQuestions = (id: string): readonly SavedQuestion[] => documents[id] ?? [];
/** The saved voice file for each text, as in voice.json. */
export const savedVoices: Record<string, string> = Object.fromEntries(Object.values(documents).flat().map((q) => [q.spoken, q.audio]));
