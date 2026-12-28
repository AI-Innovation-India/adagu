/** Everything the result screen shows, worked out by lib/rules from confirmed facts. */
import { documentNotes, type Notes } from "../rules/flags";
import { problem, type RuleResult } from "../rules/interest";
import { LAWS, type LawRow } from "../rules/laws";
import { letterInterest, maturity, type LetterInterest, type Maturity } from "../rules/letter";
import { letterNextStep, pawnNextStep, type NextStep } from "../rules/next_step";
import { pawnInterest, redemption, type PawnInterest, type Redemption } from "../rules/pawn";
import type { Confirmed, ConfirmedLetter, ConfirmedTicket } from "./draft";

export interface TicketResult {
  kind: "pawn_ticket";
  facts: ConfirmedTicket;
  asOf: string;
  interest: PawnInterest;
  step: NextStep | null;
  /** Null for a bank or finance company loan: its last date is in its own agreement. */
  window: Redemption | null;
  /** The law row behind the deadline. Null when the person entered an agreed period, or there is no deadline. */
  windowLaw: LawRow | null;
  notes: Notes;
}
export interface LetterResult {
  kind: "gold_loan_letter";
  facts: ConfirmedLetter;
  asOf: string;
  interest: LetterInterest;
  /** Null when the letter's period is not known. */
  maturity: Maturity | null;
  step: NextStep | null;
  notes: Notes;
}
export type Result = TicketResult | LetterResult;

export function resultFor(facts: Confirmed, asOf: string): RuleResult<{ result: Result }> {
  if (facts.kind === "gold_loan_letter") {
    const input = { ...facts, loanDate: facts.startDate, asOf };
    const interest = letterInterest(input);
    if (!interest.ok) return interest;
    const notes = documentNotes({ kind: facts.kind });
    if (!notes.ok) return notes;
    return { ok: true, result: { kind: facts.kind, facts, asOf, interest, maturity: facts.period && maturity(facts.startDate, asOf, facts.period), step: letterNextStep(input, interest), notes } };
  }
  const pawnDate = facts.startDate;
  const interest = pawnInterest({ ...facts, pawnDate, asOf });
  if (!interest.ok) return interest;
  if (facts.company) {
    const notes = documentNotes({ ...facts, pawnDate, asOf });
    if (!notes.ok) return notes;
    return { ok: true, result: { kind: facts.kind, facts, asOf, interest, step: pawnNextStep({ ...facts, pawnDate, asOf }), window: null, windowLaw: null, notes } };
  }
  const window = redemption(pawnDate, asOf, facts.agreedMonths);
  if (!window.ok) return window;
  const notes = documentNotes({ ...facts, pawnDate, asOf });
  if (!notes.ok) return notes;
  const row = facts.agreedMonths === null ? LAWS.find((r) => r.id === "act-11-1") : undefined;
  // Without a verified row there is no basis for the date, so none is shown.
  if (facts.agreedMonths === null && !row?.verified) return problem("invalid_input");
  return { ok: true, result: { kind: facts.kind, facts, asOf, interest, step: pawnNextStep({ ...facts, pawnDate, asOf }), window, windowLaw: row ?? null, notes } };
}

/** Today's date in India, whatever the phone's time zone. The only place the app reads the clock. */
export const todayInIndia = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
