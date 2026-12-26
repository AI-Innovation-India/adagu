import type { ConfirmedLetter, ConfirmedTicket } from "./draft";
import type { Result } from "./result";

export const MAX_QUESTION = 500;
export const CLAUSE_KEPT = "on the letter";

/** What the phone sends: the question, and the confirmed amounts, dates and terms. Never the name or number. */
export interface AskBody {
  question: string;
  asOf: string;
  facts: Omit<ConfirmedTicket, "name" | "number" | "interestRule"> | Omit<ConfirmedLetter, "name" | "number" | "defaultClause" | "slabRule">;
}
export function askBody(question: string, { facts: { name: _name, number: _number, ...facts }, asOf }: Result): AskBody {
  // The clause is free text, so only the fact that there is one is sent. The phone shows its words.
  if (facts.kind === "pawn_ticket") {
    const { interestRule: _printed, ...ticket } = facts;
    return { question, asOf, facts: ticket };
  }
  // Neither of these two sentences is sent, only which kind of rule the second one is (slabBasis).
  const { defaultClause: _clause, slabRule: _rule, ...letter } = facts;
  return { question, asOf, facts: { ...letter, goldPriceClause: letter.goldPriceClause && CLAUSE_KEPT } };
}
