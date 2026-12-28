/** The home page: each saved document worked out, and the order they are listed in. */
import type { RuleProblem } from "../rules/interest";
import { confirmDraft } from "./draft";
import { resultFor, type Result } from "./result";
import type { SavedTicket } from "./store";

export interface HomeCard {
  ticket: SavedTicket;
  /** Null until the person has confirmed the details, or when they cannot be worked out. */
  result: Result | null;
  problem: RuleProblem | null;
  /** A pawn ticket whose redemption date is within 30 days or has passed. */
  urgent: boolean;
  /** Last day before waiting costs money: the redemption deadline or the day before the next step, whichever is first. */
  actBy: string | null;
}

export function homeCard(ticket: SavedTicket, today: string): HomeCard {
  const none = { ticket, result: null, problem: null, urgent: false, actBy: null };
  const checked = ticket.confirmed ? confirmDraft(ticket.draft, today) : null;
  if (!checked?.ok) return none;
  const worked = resultFor(checked.facts, today);
  if (!worked.ok) return { ...none, problem: worked.problem };
  const { result } = worked;
  const dates = [
    ...(result.kind === "pawn_ticket" && result.window ? [result.window.deadline] : []),
    ...(result.step?.kind === "date" ? [result.step.payBy] : []),
  ].sort();
  return { ...none, result, urgent: result.kind === "pawn_ticket" && result.window !== null && result.window.status !== "OPEN", actBy: dates[0] ?? null };
}

/** Urgent first, then nearest date, then those with no date, then those not worked out. Newest first among equals. */
export function homeCards(tickets: readonly SavedTicket[], today: string): HomeCard[] {
  const group = (c: HomeCard) => (c.urgent ? 0 : c.actBy ? 1 : c.result ? 2 : 3);
  return tickets.map((t) => homeCard(t, today)).sort((a, b) =>
    group(a) - group(b) || (a.actBy ?? "").localeCompare(b.actBy ?? "") || b.ticket.createdAt - a.ticket.createdAt);
}
