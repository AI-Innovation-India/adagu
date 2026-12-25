/**
 * Does a reading fit the document type the person chose? Sarvam fills in whatever type it is asked
 * for, so a letter read as a ticket can look complete and still give a wrong rate.
 */
import type { DocumentKind, DocumentTypes, ReadField } from "../documents/schemas";
import { clean } from "../rules/text";
import type { Draft } from "./draft";

/** "sure" when the words themselves are those of the other type; "maybe" when they only hint at it. */
export type Mismatch = "sure" | "maybe";

export const otherKind = (kind: DocumentKind): DocumentKind => (kind === "pawn_ticket" ? "gold_loan_letter" : "pawn_ticket");

const DAYS = "(?:[3-9]\\d|\\d{3,})"; // 30 or more: "up to 15 days" is how some pawn tickets count half a month
const SLAB_WORDING = new RegExp(
  `above ${DAYS} days|${DAYS} நாளுக்கு மேல்|${DAYS} days[^.%]{0,12}\\d(?:\\.\\d+)? ?%|lower rate|rate slab|loan sanction letter|கடன் (?:அனுமதி|ஒப்புதல்)\\S* கடிதம்`, "u",
);
const COMPANY = /(?<![a-z])(?:ltd|limited|pvt)(?![a-z])|லிமிடெட்|பிரைவேட்/u;
const PAWN_WORDING = /pawn|pledge|redeem|redemption|adagu|(?<![a-z])(?:ticket|tkt)(?![a-z])|அடகு|அடமான|மீட்பு|மீட்க|மீட்கு|சீட்டு/u;

/** Null when the reading fits the type it was read as. */
export function mismatchIn<K extends DocumentKind>(kind: K, document: DocumentTypes[K]): Mismatch | null {
  const parts = Object.values(document) as (ReadField | Record<string, ReadField>[])[];
  const fields = parts.filter((p): p is ReadField => !Array.isArray(p));
  const rows = parts.filter((p) => Array.isArray(p)).flat();
  const text = clean([...fields, ...rows.flatMap((r) => Object.values(r))].flatMap((f) => [f.value ?? "", f.source_text ?? ""]).join("\n")).toLowerCase();
  if (kind === "pawn_ticket") {
    if (SLAB_WORDING.test(text)) return "sure";
    const empty = fields.filter((f) => f.value === null).length;
    return COMPANY.test(text) || empty * 2 > fields.length ? "maybe" : null;
  }
  // Every row of a letter's table has its days. One rate on its own, without them, is how a ticket prints it.
  if (rows.some((r) => r.day_limit?.value)) return null;
  if (PAWN_WORDING.test(text)) return "sure";
  return rows.some((r) => r.rate_number?.value) && !COMPANY.test(text) ? "maybe" : null;
}

const settled = ({ mismatch: _, ...draft }: Draft): Draft => draft;
const fits = (draft: Draft) =>
  !draft.mismatch && (draft.kind === "pawn_ticket" || draft.rows.some((r) => r.day_limit?.value));

/**
 * Which reading to go on with, once a mismatched one has been read again as the other type.
 * If neither fits, a ticket with a letter's own words is never used: the letter is, and its table
 * must then be typed in. Otherwise it is a ticket, for example from a shop with "Ltd" in its name.
 */
export function settle(first: Draft, second: Draft): { use: Draft; both: boolean } {
  if (fits(second)) return { use: second, both: false };
  const [ticket, letter] = first.kind === "pawn_ticket" ? [first, second] : [second, first];
  return { use: settled(ticket.mismatch === "sure" ? letter : ticket), both: true };
}
