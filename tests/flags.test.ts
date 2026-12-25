import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { documentNotes, FLAG_LAWS, LETTER_NOTE, type TicketFacts } from "../lib/rules/flags";
import { formatRupees } from "../lib/rules/interest";
import { LAWS, LEGAL_NOTICE } from "../lib/rules/laws";
import { parseRupeesToPaise } from "../lib/rules/normalise";

const key = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { documents: any[] };
const factsFor = (d: any): TicketFacts => ({
  kind: "pawn_ticket", principalPaise: parseRupeesToPaise(String(d.fields.principal))!, pawnDate: d.fields.pawn_date, asOf: "2026-12-25",
  receivedPaise: null, extraChargesPaise: 0, hasTamil: null, hasEnglish: null,
});
const T1 = factsFor(key.documents.find((d) => d.id === "T1"));
const T3 = factsFor(key.documents.find((d) => d.id === "T3"));
function notes(facts: Parameters<typeof documentNotes>[0], laws?: typeof LAWS) {
  const r = documentNotes(facts, laws);
  if (!r.ok) throw new Error(r.problem);
  return r;
}
const ids = (facts: TicketFacts) => notes(facts).flags.map((f) => f.id);

describe("laws.json", () => {
  test("every row is complete and has its own id", () => {
    expect(new Set(LAWS.map((r) => r.id)).size).toBe(LAWS.length);
    for (const r of LAWS) {
      for (const text of [r.id, r.act, r.section, r.quote, r.plain_en, r.plain_ta]) expect(text.trim()).not.toBe("");
      expect(r.source_url).toMatch(/^https:\/\/(indiacode\.gov\.in|indiankanoon\.org)\//);
      if (r.page !== null) expect(r.source_url.endsWith(`#page=${r.page}`)).toBe(true);
      expect(r.plain_ta).toMatch(/[\u0b80-\u0bff]/);
    }
  });
  test("the interest rate row shows no number, and left-out sources stay out", () => {
    const rate = LAWS.find((r) => r.section === "s.6(1)")!;
    expect(rate.quote + rate.plain_en + rate.plain_ta).not.toMatch(/\d|per cent|twelve/i);
    expect(JSON.stringify(LAWS)).not.toMatch(/10\(1\)\(d\)|51 of 1992/);
  });
});

describe("flags", () => {
  test("every flag maps to existing verified rows", () => {
    for (const lawIds of Object.values(FLAG_LAWS))
      for (const id of lawIds) expect(LAWS.find((r) => r.id === id), id).toMatchObject({ verified: true });
  });
  test("T3 raises the past-window flag, and only T3", () => {
    const raised = key.documents.filter((d) => d.id.startsWith("T")).map((d) => [d.id, ids(factsFor(d))]);
    expect(raised).toEqual([["T1", []], ["T2", []], ["T3", ["past_window"]], ["T4", []], ["T5", []]]);
    const [flag] = notes(T3).flags;
    expect(flag!.message.en).toContain("38 days ago");
    expect(flag!.laws.map((l) => l.section)).toEqual(["s.11(2)", "Rule 12(7)(v)", "s.12(4)"]);
  });
  test("the past-window wording says it can still be redeemed until sold, never that it is lost", () => {
    const [flag] = notes(T3).flags;
    const en = [flag!.message.en, ...flag!.laws.map((l) => l.plain_en)].join(" ");
    const ta = [flag!.message.ta, ...flag!.laws.map((l) => l.plain_ta)].join(" ");
    expect(en).toContain("you can still redeem the article until it is actually sold at auction");
    expect(ta).toContain("நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம்");
    expect(en).not.toMatch(/lost|forfeit|too late|no longer/i);
    expect(ta).not.toMatch(/இழந்|பறிபோ|பறிமுதல்/);
  });
  test("the window flag starts the day after the deadline", () => {
    expect(ids({ ...T1, asOf: "2027-08-24" })).toEqual([]);
    expect(notes({ ...T1, asOf: "2027-08-25" }).flags[0]!.message.en).toContain("1 day ago");
  });
  test("receiving less than the ticket says", () => {
    const { flags } = notes({ ...T1, receivedPaise: 44_437_50 });
    expect(flags).toMatchObject([{ id: "paid_less_than_ticket", laws: [{ section: "s.7(2)" }] }]);
    expect(flags[0]!.message.en).toBe("The ticket says ₹45,000.00, but you received ₹44,437.50. That is ₹562.50 less.");
    expect(ids({ ...T1, receivedPaise: T1.principalPaise })).toEqual([]);
    expect(ids({ ...T1, receivedPaise: T1.principalPaise + 1 })).toEqual([]);
  });
  test("extra charges ask a question", () => {
    const { flags } = notes({ ...T1, extraChargesPaise: 200_00 });
    expect(flags).toMatchObject([{ id: "extra_charges", laws: [{ section: "s.6(3)" }, { section: "s.6(2)" }] }]);
    expect(flags[0]!.message.en).not.toMatch(/illegal|not allowed|wrong/i);
  });
  test("ticket language", () => {
    expect(ids({ ...T1, hasTamil: false })).toEqual(["ticket_language"]);
    expect(ids({ ...T1, hasEnglish: false, hasTamil: true })).toEqual(["ticket_language"]);
    expect(ids({ ...T1, hasEnglish: false, hasTamil: false })).toEqual(["ticket_language"]);
    expect(ids({ ...T1, hasEnglish: true, hasTamil: true })).toEqual([]);
  });
  test("the legal notice comes with every law row, and only then", () => {
    expect(notes(T3).legalNotice).toEqual(LEGAL_NOTICE);
    expect(LEGAL_NOTICE.en).toBe("Information, not legal advice.");
    expect(notes(T1).legalNotice).toBeNull();
  });
  test("unverified rows are never shown", () => {
    const without = (id: string) => LAWS.map((r) => (r.id === id ? { ...r, verified: false } : r));
    expect(notes(T3, without("rule-12-7-v")).flags[0]!.laws.map((l) => l.id)).toEqual(["act-11-2", "act-12-4"]);
    expect(notes(T3, without("act-11-2")).flags).toEqual([]); // never a warning without the right to redeem
    expect(notes(T3, LAWS.map((r) => ({ ...r, verified: false })))).toMatchObject({ flags: [], legalNotice: null });
  });
  test("bad amounts and dates give a named problem", () => {
    expect(documentNotes({ ...T1, receivedPaise: -1 })).toEqual({ ok: false, problem: "invalid_input" });
    expect(documentNotes({ ...T1, asOf: "2026-08-16" })).toEqual({ ok: false, problem: "as_of_before_start" });
  });
});

test("no letter raises any law flag; each shows the terms note", () => {
  const letters = key.documents.filter((d) => d.document_type.startsWith("finance_company"));
  expect(letters).toHaveLength(3);
  // Even with ticket answers attached, a letter gets no law row.
  for (const d of letters)
    expect(notes({ ...T3, ...factsFor(d), extraChargesPaise: 500_00, kind: "gold_loan_letter" } as never)).toEqual({
      ok: true, flags: [], legalNotice: null, termsNote: LETTER_NOTE,
    });
  expect(LETTER_NOTE.en).toBe("These figures use the terms printed on your letter.");
});

test("Indian digit grouping", () =>
  expect([0, 99999, 100000, 12447123, 1234567800, -56250].map(formatRupees)).toEqual(
    ["₹0.00", "₹999.99", "₹1,000.00", "₹1,24,471.23", "₹1,23,45,678.00", "-₹562.50"]));
