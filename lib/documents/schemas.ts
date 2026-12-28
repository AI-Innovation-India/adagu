/**
 * What Adagu reads from each kind of document. One definition builds both the schema for
 * Sarvam Extract and the strict one for the chat fallback, so the two paths stay comparable.
 * Values are asked for as printed: turning them into numbers and dates is our code's job.
 */
import { isLabelledPersonal, maskText, type Keep } from "../rules/mask";

export type DocumentKind = "pawn_ticket" | "gold_loan_letter";

/** A value and the text it was read from. Null when the document does not show it. */
export interface ReadField {
  value: string | null;
  source_text: string | null;
}

export interface TicketItem {
  description: ReadField;
  gross_weight: ReadField;
  net_weight: ReadField;
}

export interface PawnTicket {
  shop: ReadField;
  licence_no: ReadField;
  ticket_no: ReadField;
  pawn_date: ReadField;
  principal: ReadField;
  rate_number: ReadField;
  rate_unit: ReadField;
  interest_rule: ReadField;
  items: TicketItem[];
}

export interface LetterSlab {
  day_limit: ReadField;
  rate_number: ReadField;
  rate_unit: ReadField;
}

export interface GoldLoanLetter {
  lender: ReadField;
  loan_no: ReadField;
  loan_date: ReadField;
  principal: ReadField;
  processing_fee: ReadField;
  period: ReadField;
  gold_price_clause: ReadField;
  default_clause: ReadField;
  slab_rule: ReadField;
  rate_slabs: LetterSlab[];
}

export interface DocumentTypes {
  pawn_ticket: PawnTicket;
  gold_loan_letter: GoldLoanLetter;
}

type FieldList = Record<string, string>;
interface Definition {
  fields: FieldList;
  list: { name: string; description: string; fields: FieldList };
}

const RATE_UNIT =
  "The period the interest rate is charged for, exactly as printed next to the rate, such as 'per month', 'P.M.', 'p.a.', 'மாதம்' or 'ஆண்டுக்கு'";

export const DEFINITIONS: Record<DocumentKind, Definition> = {
  pawn_ticket: {
    fields: {
      shop: "Name of the pawn shop, as printed at the top of the ticket",
      licence_no: "Pawnbroker's licence number, printed as Licence No, Lic. No or உரிம எண்",
      ticket_no: "Pawn ticket number, printed as Ticket No, TKT NO, No. or சீட்டு எண்",
      pawn_date:
        "Date the item was pledged, printed as Date or தேதி. Copy it exactly as printed, in the same order and script. Do not convert it",
      principal: "Loan amount in figures, exactly as printed, printed as Principal, Amount, LOAN Rs., அசல் or கடன் தொகை",
      rate_number: "Interest rate, the number only, as printed on the front of the ticket",
      rate_unit: RATE_UNIT,
      interest_rule:
        "The full sentence in the terms on the back that says how interest is counted, such as by day or by part of a month",
    },
    list: {
      name: "items",
      description: "Every pledged item. Leave out the total row",
      fields: {
        description: "The item's description as printed, in its own script",
        gross_weight: "Gross weight of this item in grams, as printed",
        net_weight: "Net weight of this item in grams, as printed",
      },
    },
  },
  gold_loan_letter: {
    fields: {
      lender: "Name of the finance company, as printed at the top of the letter",
      loan_no: "Loan number, printed as Loan No or கடன் எண்",
      loan_date: "Date of the loan. Copy it exactly as printed, in the same order and script. Do not convert it",
      principal: "Loan amount in figures, exactly as printed, printed as Loan Amount. Never the eligible amount",
      processing_fee: "Processing charge in rupees, as printed. '0' when the letter prints zero",
      period: "How long the loan runs, as printed, such as '12 months', printed as Period of loan, Tenure or கடன் காலம்",
      gold_price_clause:
        "The full printed sentence that says what happens if the price or value of gold falls, such as paying the difference or giving more gold. Null if no sentence says this",
      default_clause:
        "The full printed sentence that says what happens if the loan or the interest is not paid by the end of the loan period, such as an auction of the ornaments. Null if no sentence says this",
      slab_rule:
        "The full printed sentence that says which days a rate in the table covers, such as the whole period from the loan date, or only the days after a limit. Often just above the table. Null if no sentence says this",
    },
    list: {
      name: "rate_slabs",
      description:
        "Every row of the interest rate table, in order, including the last row for payment after the final limit",
      fields: {
        day_limit: "The payment period of this row exactly as printed, such as '90 days' or 'Above 180 days'",
        rate_number: "The rate of this row, the number only, from the Rate column. Never the annual equivalent",
        rate_unit: `${RATE_UNIT}. From the Rate column, never from the annual equivalent column`,
      },
    },
  },
};

type JsonSchema = Record<string, unknown>;

function objectOf(properties: JsonSchema, strict: boolean): JsonSchema {
  const base = { type: "object", properties };
  return strict ? { ...base, required: Object.keys(properties), additionalProperties: false } : base;
}

const text = (description: string, strict: boolean): JsonSchema => ({
  type: strict ? ["string", "null"] : "string",
  description,
});

function fieldSchemas(fields: FieldList, strict: boolean): JsonSchema {
  return Object.fromEntries(
    Object.entries(fields).map(([name, description]) => {
      const value = text(`${description}. Null if the document does not show it`, strict);
      const source_text = text(
        `The complete printed line or table row that '${name}' was read from, copied exactly. Null if not found`,
        strict,
      );
      // The chat model writes fields in order, so it quotes the line before picking the value.
      const properties: JsonSchema = strict ? { source_text, value } : { value, source_text };
      return [name, { ...objectOf(properties, strict), description }];
    }),
  );
}

/**
 * Table rows have plain columns and one source line for the whole row. Extract finds the row
 * but leaves the values empty when each cell is itself an object.
 */
function rowSchema(fields: FieldList, strict: boolean): JsonSchema {
  const source_text = text("The complete printed table row or lines, copied exactly", strict);
  const columns = Object.fromEntries(Object.entries(fields).map(([name, d]) => [name, text(d, strict)]));
  return objectOf(strict ? { source_text, ...columns } : { ...columns, source_text }, strict);
}

/** strict: for chat structured output. Otherwise the keyword subset that Extract accepts. */
export function buildSchema(kind: DocumentKind, strict: boolean): JsonSchema {
  const { fields, list } = DEFINITIONS[kind];
  return objectOf(
    {
      ...fieldSchemas(fields, strict),
      [list.name]: {
        type: "array",
        description: list.description,
        items: rowSchema(list.fields, strict),
      },
    },
    strict,
  );
}

/** The same field descriptions as plain text, for a prompt. */
export function describeFields(kind: DocumentKind): string {
  const { fields, list } = DEFINITIONS[kind];
  const lines = (f: FieldList, indent: string) => Object.entries(f).map(([name, d]) => `${indent}- ${name}: ${d}.`);
  return [
    ...lines(fields, ""),
    `- ${list.name}: ${list.description}. Each row has:`,
    ...lines(list.fields, "  "),
    "For each field, source_text is the complete printed line it was read from, and value is the field itself. Never write a placeholder such as '...'.",
  ].join("\n");
}

function readField(raw: unknown): ReadField {
  const readText = (v: unknown) => {
    if (typeof v !== "string" && typeof v !== "number") return null;
    const s = String(v).trim();
    // Models sometimes write a placeholder such as "..." instead of null.
    return /^(null|n\/a|none|[\s.…_-]*)$/i.test(s) ? null : s;
  };
  const field = (raw ?? {}) as Record<string, unknown>;
  const value = typeof raw === "object" ? readText(field.value) : null;
  return { value, source_text: value === null ? null : readText(field.source_text) };
}

/** Fields whose own number the app uses, so it is not hidden. Every other text is searched for personal numbers. */
const LOAN_NUMBERS = ["licence_no", "ticket_no", "loan_no", "pawn_date", "loan_date", "rate_number", "gross_weight", "net_weight", "day_limit"];
const LOAN_AMOUNTS = ["principal", "processing_fee"];
type Fields = Record<string, ReadField>;

function hidePersonal(all: Fields[]): Fields[] {
  const keep = (names: string[]) => all.flatMap((fields) => names.flatMap((name) => {
    const { value = null, source_text = null } = fields[name] ?? {};
    return value === null || isLabelledPersonal(value, source_text) ? [] : [value];
  }));
  const kept: Keep = { numbers: keep(LOAN_NUMBERS), amounts: keep(LOAN_AMOUNTS) };
  const hide = (text: string | null) => text === null ? null : maskText(text, kept);
  return all.map((fields) => Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, { value: hide(f.value), source_text: hide(f.source_text) }])));
}

/** Makes a model's JSON safe to use: known fields only, anything absent is null, and personal numbers are hidden. */
export function toDocument<K extends DocumentKind>(kind: K, raw: unknown): DocumentTypes[K] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("result is not an object");
  const source = raw as Record<string, unknown>;
  const { fields, list } = DEFINITIONS[kind];
  const pick = (names: FieldList, from: Record<string, unknown>) =>
    Object.fromEntries(Object.keys(names).map((name) => [name, readField(from[name])]));
  const pickRow = (row: unknown) => {
    const cells = (row ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(list.fields).map((name) => [name, readField({ value: cells[name], source_text: cells.source_text })]),
    );
  };
  const rows = Array.isArray(source[list.name]) ? (source[list.name] as unknown[]) : [];
  const [own, ...cleanRows] = hidePersonal([pick(fields, source), ...rows.map(pickRow)]);
  return {
    ...own,
    [list.name]: cleanRows.filter((row) => Object.values(row).some((f) => f.value !== null)),
  } as unknown as DocumentTypes[K];
}
