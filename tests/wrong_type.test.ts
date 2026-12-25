/** A document read as the wrong type is noticed, and no figure is worked out from it. */
import { describe, expect, test } from "vitest";
import right from "./fixtures/m00_photographed_extract.json";
import wrong from "./fixtures/wrong_type_extract.json";
import { changeKind, confirmDraft, draftFromRead, type Draft } from "../lib/app/draft";
import { homeCard } from "../lib/app/home";
import { settle } from "../lib/app/wrong_type";
import type { DocumentKind } from "../lib/documents/schemas";

const TODAY = "2026-12-25";
const read = (kind: DocumentKind, document: unknown): Draft => draftFromRead(kind, structuredClone(document) as never);
const docs = right.documents as Record<string, any>;
const kindOf = (id: string): DocumentKind => (id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter");
const L1asTicket = () => read("pawn_ticket", wrong.L1_as_pawn_ticket);
const T5asLetter = () => read("gold_loan_letter", wrong.T5_as_gold_loan_letter);
const nothing = { value: null, source_text: null };

test("the saved wrong-type readings of L1 and T5 are noticed", () => {
  expect([L1asTicket().mismatch, T5asLetter().mismatch]).toEqual(["sure", "sure"]);
});

test("none of the 8 right readings is, on the photos or with the back or the name missing", () => {
  for (const [id, document] of Object.entries(docs)) {
    expect(read(kindOf(id), document).mismatch, id).toBeUndefined();
    if (id.startsWith("T")) expect(read("pawn_ticket", { ...document, shop: nothing, licence_no: nothing, interest_rule: nothing }).mismatch, id).toBeUndefined();
  }
});

test("no figure comes from a mismatched reading, even with every field filled in or marked confirmed", () => {
  const draft = L1asTicket();
  draft.fields.licence_no = { value: "", source: null, absent: true };
  const { mismatch: _, ...unchecked } = draft;
  expect(confirmDraft(unchecked, TODAY).ok).toBe(true); // without the check, a wrong total would be shown
  expect(confirmDraft(draft, TODAY)).toEqual({ ok: false, issues: { kind: "wrong_type" } });
  expect(homeCard({ id: "x", createdAt: 0, draft, confirmed: true, photos: [] }, TODAY).result).toBeNull();
});

describe("a ticket reading", () => {
  const ticket = (change: object) => read("pawn_ticket", { ...docs.T1, ...change }).mismatch;
  const rule = (text: string) => ticket({ interest_rule: { value: text, source_text: text } });
  test("with a letter's words is a letter", () => {
    for (const text of ["Loan Sanction Letter", "Above 180 days | 24% p.a.", "90 days | 16% p.a.", "180 நாளுக்கு மேல் 24%"]) expect(rule(text), text).toBe("sure");
    for (const value of ["Ponnoli Gold Finance Ltd", "X Gold Credit Pvt. Limited", "PVT"]) expect(ticket({ shop: { value, source_text: value } }), value).toBe("maybe");
  });
  test("with a ticket's own way of counting days is not", () => {
    for (const text of ["Up to 15 days = half month, above 15 days = full month", "Redeem within 365 days. Interest 2% per month.", "Unlimited"]) expect(rule(text), text).toBeUndefined();
  });
  test("with most fields empty may be a letter", () => {
    const empty = { shop: nothing, licence_no: nothing, ticket_no: nothing, interest_rule: nothing };
    expect(ticket(empty)).toBeUndefined();
    expect(ticket({ ...empty, rate_unit: nothing })).toBe("maybe");
  });
});

test("a letter reading is a ticket only when no row has its days", () => {
  const letter = (change: object) => read("gold_loan_letter", { ...wrong.T5_as_gold_loan_letter, ...change }).mismatch;
  expect(letter({ rate_slabs: [] })).toBe("sure");
  expect(letter({ lender: nothing })).toBe("maybe"); // the shop's name is sometimes not read
  expect(letter({ lender: nothing, rate_slabs: [] })).toBeUndefined();
  expect(letter({ rate_slabs: docs.L1.rate_slabs })).toBeUndefined();
  expect(read("gold_loan_letter", { ...docs.L1, rate_slabs: [] }).mismatch).toBeUndefined();
});

describe("after reading again as the other type", () => {
  const letter = () => read("gold_loan_letter", docs.L1);
  const blankLetter = () => read("gold_loan_letter", { ...docs.L1, rate_slabs: [] });
  const ltdTicket = () => read("pawn_ticket", { ...docs.T1, shop: { value: "Sri Pawn Pvt Ltd", source_text: null } });
  test("the reading that fits is used", () => {
    expect(settle(L1asTicket(), letter())).toEqual({ use: letter(), both: false });
    expect(settle(T5asLetter(), read("pawn_ticket", docs.T5)).use.kind).toBe("pawn_ticket");
  });
  test("a real ticket from a Ltd shop is not stuck, whichever type was chosen first", () => {
    for (const { use, both } of [settle(ltdTicket(), T5asLetter()), settle(T5asLetter(), ltdTicket())]) {
      expect([use.kind, use.mismatch, both]).toEqual(["pawn_ticket", undefined, true]);
      expect(confirmDraft(use, TODAY).ok).toBe(true);
    }
  });
  test("a letter whose table was not read must have it typed in, never falling back to the ticket", () => {
    const { use } = settle(L1asTicket(), blankLetter());
    expect([use.kind, use.mismatch]).toEqual(["gold_loan_letter", undefined]);
    expect(confirmDraft(use, TODAY)).toMatchObject({ ok: false, issues: { rows: "no_rows" } });
  });
});

test("choosing the other type by hand drops the wrong rate and asks for the rest", () => {
  const draft = changeKind(L1asTicket(), "gold_loan_letter");
  expect(draft.mismatch).toBeUndefined();
  expect(confirmDraft(draft, TODAY)).toMatchObject({ ok: false, issues: { rows: "no_rows", processing_fee: "missing" } });
});
