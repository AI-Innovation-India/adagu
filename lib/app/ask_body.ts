import type { ConfirmedLetter, ConfirmedTicket } from "./draft";
import type { Result } from "./result";

export const MAX_QUESTION = 500;

/** What the phone sends: the question, and the confirmed amounts, dates and terms. Never the name or number. */
export interface AskBody {
  question: string;
  asOf: string;
  facts: Omit<ConfirmedTicket, "name" | "number"> | Omit<ConfirmedLetter, "name" | "number">;
}
export function askBody(question: string, { facts: { name: _name, number: _number, ...facts }, asOf }: Result): AskBody {
  return { question, asOf, facts };
}
