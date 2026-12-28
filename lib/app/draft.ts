/**
 * What the confirm screen edits. Values stay as text, as printed or typed, until the person
 * confirms; only then are they turned into exact numbers and dates. Anything unclear is an
 * issue to fix, never a guess.
 */
import type { DocumentKind, DocumentTypes, ReadField } from "../documents/schemas";
import { parseIndianDate } from "../rules/dates";
import { isPrincipal } from "../rules/interest";
import { isCompanyLoan } from "../rules/lender";
import { letterInterest, slabBasisOf, type Slab, type SlabBasis } from "../rules/letter";
import { parseDayLimit, parsePeriod, parseRateNumber, parseRateUnit, parseRupeesToPaise, type Period, type RateUnit } from "../rules/normalise";
import { CONVENTIONS, isAgreedPeriod, type Convention } from "../rules/pawn";
import { clean } from "../rules/text";
import { mismatchIn, type Mismatch } from "./wrong_type";

export interface DraftField {
  value: string;
  /** The text it was read from. Null when it was not read. */
  source: string | null;
  /** The person says the document does not show it. Only for fields no figure depends on. */
  absent?: boolean;
}

export type FieldType = "text" | "date" | "money" | "rate" | "unit" | "convention" | "limit" | "period";
export interface FieldSpec {
  name: string;
  type: FieldType;
  /** No figure depends on it, so "not printed" is an acceptable answer. */
  canBeAbsent?: boolean;
  /** Many papers do not have it, so an empty box is no problem. Also missing from tickets saved before it was added. */
  optional?: boolean;
  /** Readings saved before it was added never looked for it, which is not the same as finding none. */
  newer?: boolean;
}

export const FIELDS: Record<DocumentKind, { fields: FieldSpec[]; rows: "items" | "rate_slabs"; columns: FieldSpec[] }> = {
  pawn_ticket: {
    fields: [
      { name: "shop", type: "text", canBeAbsent: true },
      { name: "licence_no", type: "text", canBeAbsent: true },
      { name: "ticket_no", type: "text", canBeAbsent: true },
      { name: "pawn_date", type: "date" },
      { name: "principal", type: "money" },
      { name: "rate_number", type: "rate" },
      { name: "rate_unit", type: "unit" },
      { name: "interest_rule", type: "convention" },
    ],
    rows: "items",
    columns: [
      { name: "description", type: "text", canBeAbsent: true },
      { name: "gross_weight", type: "text", canBeAbsent: true },
      { name: "net_weight", type: "text", canBeAbsent: true },
    ],
  },
  gold_loan_letter: {
    fields: [
      { name: "lender", type: "text", canBeAbsent: true },
      { name: "loan_no", type: "text", canBeAbsent: true },
      { name: "loan_date", type: "date" },
      { name: "principal", type: "money" },
      { name: "processing_fee", type: "money" },
      { name: "period", type: "period", optional: true },
      { name: "gold_price_clause", type: "text", optional: true },
      { name: "default_clause", type: "text", optional: true, newer: true },
      { name: "slab_rule", type: "text", optional: true, newer: true },
    ],
    rows: "rate_slabs",
    columns: [
      { name: "day_limit", type: "limit" },
      { name: "rate_number", type: "rate" },
      { name: "rate_unit", type: "unit" },
    ],
  },
};

type Fields = Record<string, DraftField>;

/** Optional questions about a pawn ticket. Empty means not answered. */
export interface Answers {
  agreedMonths: string;
  received: string;
  extraCharges: string;
  hasTamil: "" | "yes" | "no";
  hasEnglish: "" | "yes" | "no";
}

export interface Draft {
  kind: DocumentKind;
  fields: Fields;
  rows: Fields[];
  answers: Answers;
  /** The reading looks like the other type of document. Nothing is worked out from it. */
  mismatch?: Mismatch;
}

const NO_ANSWERS: Answers = { agreedMonths: "", received: "", extraCharges: "", hasTamil: "", hasEnglish: "" };

/** The amount, date or rate could not be read. No figure can be worked out without them. */
export function neededUnread(draft: Draft): boolean {
  const { fields, columns } = FIELDS[draft.kind];
  const unread = (specs: FieldSpec[], from: Fields) => specs.some(({ name, type }) =>
    (name === "principal" || type === "date" || type === "rate" || type === "unit") && parseField(type, from[name]?.value ?? "") === undefined);
  return unread(fields, draft.fields) || (draft.kind === "gold_loan_letter" && (draft.rows.length === 0 || draft.rows.some((row) => unread(columns, row))));
}

/** Which convention the ticket's own words describe. Null unless exactly one fits. */
export function conventionFrom(text: string | null): Convention | null {
  if (text === null) return null;
  const s = clean(text).toLowerCase();
  const fits: Record<Convention, boolean> = {
    month_part_full: /part of (a|the) month|மாதத்தின் ஒரு பகுதி/u.test(s) && /full|முழு/u.test(s),
    month_half_15: /15/.test(s) && /half|அரை/u.test(s),
    annual_daily_365: /365/.test(s),
    monthly_daily_30: /1 ?\/ ?30(?!\d)/.test(s),
  };
  const found = CONVENTIONS.filter((c) => fits[c]);
  return found.length === 1 ? found[0]! : null;
}

function draftField({ type }: FieldSpec, read: ReadField): DraftField {
  const { value, source_text } = read;
  if (value === null) return { value: "", source: null };
  // For the two pick-lists the printed words stay visible even when we cannot match them.
  if (type === "unit") return { value: parseRateUnit(value) ?? "", source: source_text ?? value };
  if (type === "convention") return { value: conventionFrom(value) ?? "", source: value };
  return { value, source: source_text };
}

export function draftFromRead<K extends DocumentKind>(kind: K, document: DocumentTypes[K]): Draft {
  const { fields, rows, columns } = FIELDS[kind];
  const read = document as unknown as Record<string, ReadField> & Record<string, Record<string, ReadField>[]>;
  const pick = (specs: FieldSpec[], from: Record<string, ReadField>) =>
    Object.fromEntries(specs.flatMap((spec) => {
      const field = from[spec.name];
      return !field && spec.newer ? [] : [[spec.name, draftField(spec, field ?? { value: null, source_text: null })]];
    }));
  const mismatch = mismatchIn(kind, document);
  return {
    ...(mismatch && { mismatch }),
    kind,
    fields: pick(fields, read),
    rows: (read[rows] as unknown as Record<string, ReadField>[]).map((row) => pick(columns, row)),
    answers: NO_ANSWERS,
  };
}

export const emptyRow = (kind: DocumentKind): Fields =>
  Object.fromEntries(FIELDS[kind].columns.map(({ name }) => [name, { value: "", source: null }]));

/** Fields that mean the same thing on both documents. */
const SAME_FIELD: Record<string, string> = { shop: "lender", ticket_no: "loan_no", pawn_date: "loan_date", principal: "principal" };

/** Keeps what both documents share. Everything else must be read again or typed. */
export function changeKind(draft: Draft, kind: DocumentKind): Draft {
  if (kind === draft.kind) return draft;
  const pairs = Object.entries(SAME_FIELD).map(([a, b]) => (kind === "gold_loan_letter" ? [b, a] : [a, b]));
  const from = new Map(pairs as [string, string][]);
  const fields = FIELDS[kind].fields.map(({ name }) => [name, draft.fields[from.get(name) ?? ""] ?? { value: "", source: null }]);
  return { kind, fields: Object.fromEntries(fields), rows: [], answers: NO_ANSWERS };
}

export type Issue =
  | "missing" | "unreadable" | "after_today" | "bad_amount" | "fee_too_big" | "no_rows" | "slab_order" | "agreed_too_short" | "wrong_type";

interface ConfirmedBase {
  name: string | null;
  number: string | null;
  principalPaise: number;
  startDate: string;
}
export interface ConfirmedTicket extends ConfirmedBase {
  kind: "pawn_ticket";
  rate: string;
  unit: RateUnit;
  convention: Convention;
  agreedMonths: number | null;
  receivedPaise: number | null;
  extraChargesPaise: number;
  hasTamil: boolean | null;
  hasEnglish: boolean | null;
  /** It is a bank's or finance company's loan, so no pawnbroker law and no last date goes with it. */
  company?: true;
  /** The ticket's own words on interest, as read. */
  interestRule?: string;
}
export interface ConfirmedLetter extends ConfirmedBase {
  kind: "gold_loan_letter";
  processingFeePaise: number;
  period: Period | null;
  /** The letter's own words on a fall in the gold price. */
  goldPriceClause: string | null;
  /** Its own words on not paying in time. Null: it has none. Undefined: it was read before Adagu asked for this. */
  defaultClause?: string | null;
  /** Its own words on which days a rate covers. Null and undefined as above. */
  slabRule?: string | null;
  /** What that sentence says. Null: not clear, or it was never read. */
  slabBasis: SlabBasis | null;
  slabs: Slab[];
}
export type Confirmed = ConfirmedTicket | ConfirmedLetter;

/** Issues are keyed by field name, "rows.0.rate_number" for a table cell, or "answers.received". */
export type Confirmation = { ok: true; facts: Confirmed } | { ok: false; issues: Record<string, Issue> };

export function parseField(type: FieldType, value: string): string | number | Period | null | undefined {
  switch (type) {
    case "text": return value.trim();
    case "date": return parseIndianDate(value) ?? undefined;
    case "money": return parseRupeesToPaise(value) ?? undefined;
    case "rate": return parseRateNumber(value) ?? undefined;
    case "unit": return value === "per_month" || value === "per_annum" ? value : undefined;
    case "convention": return CONVENTIONS.find((c) => c === value);
    case "limit": return parseDayLimit(value);
    case "period": return parsePeriod(value);
  }
}

const yesNo = (answer: string) => (answer === "" ? null : answer === "yes");

export function confirmDraft(draft: Draft, asOf: string): Confirmation {
  if (draft.mismatch) return { ok: false, issues: { kind: "wrong_type" } };
  const spec = FIELDS[draft.kind];
  const issues: Record<string, Issue> = {};
  const read = (specs: FieldSpec[], from: Fields, prefix = "") =>
    Object.fromEntries(specs.map(({ name, type, canBeAbsent, optional }) => {
      const field = from[name];
      if ((canBeAbsent && field?.absent) || (optional && !field?.value.trim())) return [name, null];
      const value = field?.value.trim() ? parseField(type, field.value) : undefined;
      if (value === undefined) issues[prefix + name] = field?.value.trim() ? "unreadable" : "missing";
      else if (type === "rate" && Number(value) === 0) issues[prefix + name] = "bad_amount";
      return [name, value];
    }));
  const v = read(spec.fields, draft.fields) as Record<string, any>;
  const rows = draft.rows.map((row, i) => read(spec.columns, row, `rows.${i}.`) as Record<string, any>);

  // A letter's rows are its rates. A ticket's are the pledged items, which no figure depends on.
  if (rows.length === 0 && draft.kind === "gold_loan_letter") issues.rows = "no_rows";

  const dateField = draft.kind === "pawn_ticket" ? "pawn_date" : "loan_date";
  const startDate = v[dateField] as string;
  if (startDate !== undefined && startDate > asOf) issues[dateField] = "after_today";
  if (v.principal !== undefined && !isPrincipal(v.principal)) issues.principal = "bad_amount";
  const base = { principalPaise: v.principal as number, startDate };

  let facts: Confirmed;
  if (draft.kind === "pawn_ticket") {
    const { answers } = draft;
    const optional = <T,>(name: keyof Answers, parse: (text: string) => T | null, valid: (value: T) => boolean, bad: Issue) => {
      if (!answers[name].trim()) return null;
      const value = parse(answers[name]);
      if (value === null) issues[`answers.${name}`] = "unreadable";
      else if (!valid(value)) issues[`answers.${name}`] = bad;
      return value;
    };
    const amount = (paise: number) => paise === 0 || isPrincipal(paise);
    const months = (text: string) => (/^\d{1,4}$/.test(clean(text)) ? Number(clean(text)) : null);
    facts = {
      kind: "pawn_ticket", ...base, name: v.shop, number: v.ticket_no,
      rate: v.rate_number, unit: v.rate_unit, convention: v.interest_rule,
      agreedMonths: optional("agreedMonths", months, isAgreedPeriod, "agreed_too_short"),
      receivedPaise: optional("received", parseRupeesToPaise, amount, "bad_amount"),
      extraChargesPaise: optional("extraCharges", parseRupeesToPaise, amount, "bad_amount") ?? 0,
      hasTamil: yesNo(answers.hasTamil), hasEnglish: yesNo(answers.hasEnglish),
      ...(isCompanyLoan({ name: v.shop ?? null, hasLicence: Boolean(v.licence_no), printed: [draft.fields, ...draft.rows].flatMap((from) => Object.values(from).map((f) => f.source)) }) && { company: true as const }),
      ...(draft.fields.interest_rule?.source && { interestRule: draft.fields.interest_rule.source }),
    };
  } else {
    if (v.processing_fee > v.principal) issues.processing_fee = "fee_too_big";
    const slabs = rows.map((r): Slab => ({ withinDays: r.day_limit, rate: r.rate_number, unit: r.rate_unit }));
    facts = { kind: "gold_loan_letter", ...base, name: v.lender, number: v.loan_no, processingFeePaise: v.processing_fee, period: v.period, goldPriceClause: v.gold_price_clause, slabs, slabBasis: slabBasisOf(v.slab_rule), ...(draft.fields.default_clause && { defaultClause: v.default_clause }), ...(draft.fields.slab_rule && { slabRule: v.slab_rule }) };
    // With every field readable, the only thing left for the rules to refuse is the order of the slabs.
    if (Object.keys(issues).length === 0) {
      const tried = letterInterest({ ...facts, loanDate: startDate, asOf });
      if (!tried.ok && tried.problem === "invalid_input") issues.rows = "slab_order";
    }
  }
  return Object.keys(issues).length === 0 ? { ok: true, facts } : { ok: false, issues };
}
