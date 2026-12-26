/** Questions on two samples with the answers Sarvam really gave, made by scripts/demo_questions.ts. */
import saved from "../../data/samples/demo/questions.json";
import type { Reply } from "../rules/answer";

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

export const savedQuestions = (id: string): readonly SavedQuestion[] => documents[id] ?? [];
/** The saved voice file for each text, as in voice.json. */
export const savedVoices: Record<string, string> = Object.fromEntries(Object.values(documents).flat().map((q) => [q.spoken, q.audio]));
