import type { ConfirmedLetter, ConfirmedTicket } from "./draft";
import type { Result } from "./result";

export const MAX_QUESTION = 500;
export const CLAUSE_KEPT = "on the letter";

/** What the phone sends: the question, and the confirmed amounts, dates and terms. Never the name or number. */
export interface AskBody {
  question: string;
  asOf: string;
  facts: Omit<ConfirmedTicket, "name" | "number"> | Omit<ConfirmedLetter, "name" | "number">;
}
export function askBody(question: string, { facts: { name: _name, number: _number, ...facts }, asOf }: Result): AskBody {
  // The clause is free text, so only the fact that there is one is sent. The phone shows its words.
  return { question, asOf, facts: facts.kind === "gold_loan_letter" ? { ...facts, goldPriceClause: facts.goldPriceClause && CLAUSE_KEPT } : facts };
}
