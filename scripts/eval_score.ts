/** Scoring and the go/no-go decision for scripts/eval_vision.ts. No network, no files. */
import type { DocumentKind, GoldLoanLetter, PawnTicket } from "../lib/documents/schemas";
import { parseIndianDate } from "../lib/rules/dates";
import {
  parseDayLimit, parseRateNumber, parseRateUnit, parseRupeesToPaise, type RateUnit,
} from "../lib/rules/normalise";

export type SetName = "clean" | "photographed" | "real";
export const PATHS = ["extract", "parse+chat"] as const;
export type PathName = (typeof PATHS)[number];

/** The parts of an answer_key.json or truth.json document that are scored. */
export interface Truth {
  id: string;
  files: string[];
  document_type: string;
  fields: {
    principal: number | string;
    pawn_date?: string;
    loan_date?: string;
    interest_rate?: string;
    interest_rate_unit?: RateUnit;
    interest_rule_on_back_ta?: string;
    interest_rule_on_back_en?: string;
    rate_slabs?: { within_days: number | null; rate: string; unit: RateUnit }[];
  };
}

export interface FieldScore {
  field: "principal" | "date" | "rate" | "slabs";
  right: boolean;
  expected: string;
  read: string;
}

export interface Row {
  set: SetName;
  id: string;
  kind: DocumentKind;
  path: PathName;
  scores: FieldScore[];
  /** Interest rule from the back of a ticket: reported, but not part of the decision. */
  rule?: string | null;
  seconds: number;
  error: string | null;
}

export const kindOf = (truth: Truth): DocumentKind =>
  truth.document_type.startsWith("pawn_ticket") ? "pawn_ticket" : "gold_loan_letter";

const rupees = (paise: number | null) => (paise === null ? null : (paise / 100).toFixed(2));
/** The value we compare, plus the raw text when it differs, so a parsing fault is visible too. */
const shown = (value: string | null, raw: string | null) =>
  value === null ? (raw === null ? "not found" : `unreadable: "${raw}"`) : value;

export function expectedScores(truth: Truth): FieldScore[] {
  return score(truth, null);
}

export function score(truth: Truth, doc: PawnTicket | GoldLoanLetter | null): FieldScore[] {
  const f = truth.fields;
  const kind = kindOf(truth);
  const principal = doc?.principal.value ?? null;
  const readPaise = parseRupeesToPaise(principal);
  const wantPaise = parseRupeesToPaise(String(f.principal));
  const wantDate = (kind === "pawn_ticket" ? f.pawn_date : f.loan_date) ?? null;
  if (wantPaise === null || wantDate === null) throw new Error("the answer key is missing a principal or date");
  const rawDate = doc === null ? null : "pawn_date" in doc ? doc.pawn_date.value : doc.loan_date.value;
  const readDate = parseIndianDate(rawDate);
  const scores: FieldScore[] = [
    { field: "principal", right: readPaise === wantPaise, expected: rupees(wantPaise)!, read: shown(rupees(readPaise), principal) },
    { field: "date", right: readDate === wantDate, expected: wantDate, read: shown(readDate, rawDate) },
  ];
  if (kind === "pawn_ticket") {
    const ticket = doc as PawnTicket | null;
    const want = `${parseRateNumber(f.interest_rate ?? null)} ${f.interest_rate_unit}`;
    const rate = parseRateNumber(ticket?.rate_number.value ?? null);
    const unit = parseRateUnit(ticket?.rate_unit.value ?? null);
    const raw = ticket && [ticket.rate_number.value, ticket.rate_unit.value].filter(Boolean).join(" ");
    const read = rate && unit ? `${rate} ${unit}` : null;
    scores.push({ field: "rate", right: read === want, expected: want, read: shown(read, raw || null) });
  } else {
    const slab = (limit: number | null | undefined, rate: string | null, unit: string | null) =>
      `${limit === undefined ? "?" : (limit ?? "after")}: ${rate ?? "?"} ${unit ?? "?"}`;
    const want = (f.rate_slabs ?? []).map((s) => slab(s.within_days, parseRateNumber(s.rate), s.unit)).join("; ");
    const read = ((doc as GoldLoanLetter | null)?.rate_slabs ?? [])
      .map((s) => slab(parseDayLimit(s.day_limit.value), parseRateNumber(s.rate_number.value), parseRateUnit(s.rate_unit.value)))
      .join("; ");
    scores.push({ field: "slabs", right: want !== "" && read === want, expected: want, read: read || "not found" });
  }
  return scores;
}

/** Compares the interest rule letter by letter, ignoring spaces and punctuation, in either language. */
export function ruleResult(truth: Truth, ticket: PawnTicket): string {
  const read = ticket.interest_rule.value;
  if (read === null) return "not found";
  const letters = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
  const wanted = [truth.fields.interest_rule_on_back_ta, truth.fields.interest_rule_on_back_en].filter((s) => s !== undefined);
  return wanted.some((w) => letters(read).includes(letters(w))) ? "right" : `differs, read: "${read}"`;
}

export const allRight = (row: Row) => row.scores.every((s) => s.right);

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export interface Decision {
  verdict: "GO" | "LETTERS-OFF" | "NO-GO" | "NO DECISION";
  reason: string;
  path: PathName | null;
}

/** The M00 rule. Only photographed and real documents count; clean images cannot earn a GO. */
export function decide(rows: Row[]): Decision {
  const pick = (path: PathName, set: SetName, kind: DocumentKind) =>
    rows.filter((r) => r.path === path && r.set === set && r.kind === kind);
  const tally = PATHS.map((path) => {
    const tickets = pick(path, "photographed", "pawn_ticket");
    const letters = pick(path, "photographed", "gold_loan_letter");
    const real = pick(path, "real", "pawn_ticket");
    const time = median(rows.filter((r) => r.path === path && r.set !== "clean").map((r) => r.seconds));
    const right = (list: Row[]) => list.filter(allRight).length;
    return {
      path, tickets, letters,
      ticketsRight: right(tickets), lettersRight: right(letters), realRight: right(real), realCount: real.length, time,
      ticketsPass: right(tickets) >= 4 && right(real) >= real.length - 1 && time !== null && time <= 30,
      lettersPass: right(letters) >= 2,
    };
  });
  const clean = PATHS.map((path) => pick(path, "clean", "pawn_ticket"));
  if (clean.some((c) => c.length >= 5) && clean.every((c) => c.filter(allRight).length < 4)) {
    return { verdict: "NO-GO", reason: "fewer than 4 of 5 tickets were right even on clean images", path: null };
  }
  if (tally.some((t) => t.tickets.length < 5 || t.letters.length < 3)) {
    return { verdict: "NO DECISION", reason: "the photographed set is missing or incomplete (it needs 5 tickets and 3 letters)", path: null };
  }
  const describe = (t: (typeof tally)[number]) =>
    `${t.path}: ${t.ticketsRight}/${t.tickets.length} photographed tickets, ` +
    `${t.realRight}/${t.realCount} real tickets, ${t.lettersRight}/${t.letters.length} letters, median ${t.time?.toFixed(1)} s`;
  const best = (list: typeof tally) =>
    [...list].sort((a, b) => b.ticketsRight + b.lettersRight - (a.ticketsRight + a.lettersRight) || a.time! - b.time!)[0]!;
  const passing = tally.filter((t) => t.ticketsPass);
  if (passing.length === 0) return { verdict: "NO-GO", reason: tally.map(describe).join(" | "), path: null };
  const full = passing.filter((t) => t.lettersPass);
  const chosen = best(full.length ? full : passing);
  return { verdict: full.length ? "GO" : "LETTERS-OFF", reason: describe(chosen), path: chosen.path };
}
