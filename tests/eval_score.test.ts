import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { buildSchema, toDocument } from "../lib/documents/schemas";
import { decide, kindOf, ruleResult, score, type PathName, type Row, type SetName, type Truth } from "../scripts/eval_score";

const key = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { documents: any[] };
const f = (value: string | null) => ({ value, source_text: value });

/** What a perfect reader would return: the text printed on the document. */
function perfect(d: any) {
  const x = d.fields;
  if (kindOf(d) === "pawn_ticket") {
    return { pawn_date: f(x.date_as_printed), principal: f(`${x.principal.toLocaleString("en-IN")}/-`),
      rate_number: f(x.interest_rate), rate_unit: f(x.interest_rate_as_printed), items: [] };
  }
  return { loan_date: f(x.date_as_printed), principal: f(`Rs. ${x.principal.toLocaleString("en-IN")}`),
    rate_slabs: x.rate_slabs.map((s: any) => ({
      day_limit: s.within_days ? `${s.within_days} days` : "Above 180 days", rate_number: s.rate,
      rate_unit: s.unit === "per_month" ? "per month" : "p.a.", source_text: "the row",
    })) };
}

describe("scoring against the real answer key", () => {
  test.each(key.documents.map((d) => [d.id, d]))("%s printed text scores all right", (_id, d) => {
    const scores = score(d as Truth, toDocument(kindOf(d), perfect(d)));
    expect(scores.filter((s) => !s.right)).toEqual([]);
    expect(scores).toHaveLength(3);
  });
  test("one wrong value is caught in each field", () => {
    const t2 = key.documents.find((d) => d.id === "T2");
    const bad = { ...perfect(t2), pawn_date: f("01/02/2026"), principal: f("28,600/-"), rate_unit: f("per month") };
    expect(score(t2, toDocument("pawn_ticket", bad)).map((s) => s.right)).toEqual([false, false, false]);
  });
  test("a missing slab makes the letter wrong", () => {
    const l1 = key.documents.find((d) => d.id === "L1");
    const doc: any = perfect(l1);
    doc.rate_slabs.pop();
    expect(score(l1, toDocument("gold_loan_letter", doc)).map((s) => s.right)).toEqual([true, true, false]);
  });
  test("nothing read is all wrong", () => {
    for (const d of key.documents) expect(score(d, null).every((s) => !s.right)).toBe(true);
  });
});

test("interest rule is compared in either language", () => {
  const t1 = key.documents.find((d) => d.id === "T1");
  const read = (value: string | null) => ruleResult(t1, toDocument("pawn_ticket", { interest_rule: f(value) }));
  expect(read(`1. ${t1.fields.interest_rule_on_back_ta}`)).toBe("right");
  expect(read("Interest is per month. Any part of a month is charged as a full month")).toBe("right");
  expect(read("Interest is per year.")).toMatch(/^differs/);
  expect(read(null)).toBe("not found");
});

test("absent or malformed fields become null", () => {
  const doc = toDocument("pawn_ticket", { shop: { value: " ", source_text: "x" }, principal: "45,000", ticket_no: f("..."), items: [{}, null] });
  expect(doc.shop).toEqual({ value: null, source_text: null });
  expect(doc.principal.value).toBeNull();
  expect(doc.ticket_no.value).toBeNull();
  expect(doc.items).toEqual([]);
  const row = { description: "Ring", gross_weight: "4.120", net_weight: null, source_text: "Ring 4.120" };
  expect(toDocument("pawn_ticket", { items: [row] }).items).toEqual([
    { description: { value: "Ring", source_text: "Ring 4.120" }, gross_weight: { value: "4.120", source_text: "Ring 4.120" },
      net_weight: { value: null, source_text: null } },
  ]);
  expect(() => toDocument("pawn_ticket", null)).toThrow();
});

test("extract schema uses only the keywords Sarvam accepts", () => {
  const walk = (s: any) => {
    expect(["object", "array", "string"]).toContain(s.type);
    for (const k of Object.keys(s)) expect(["type", "properties", "items", "description"]).toContain(k);
    Object.values(s.properties ?? {}).forEach(walk);
    if (s.items) walk(s.items);
  };
  walk(buildSchema("pawn_ticket", false));
  walk(buildSchema("gold_loan_letter", false));
});

describe("decision", () => {
  const make = (set: SetName, path: PathName, kind: Row["kind"], total: number, right: number, seconds = 10): Row[] =>
    Array.from({ length: total }, (_, i) => ({
      set, path, kind, id: `${i}`, seconds, error: null,
      scores: [{ field: "principal", right: i < right, expected: "", read: "" }],
    }));
  const photos = (path: PathName, tickets: number, letters: number, seconds = 10) => [
    ...make("photographed", path, "pawn_ticket", 5, tickets, seconds), ...make("photographed", path, "gold_loan_letter", 3, letters, seconds)];
  const verdict = (...rows: Row[][]) => decide(rows.flat()).verdict;

  test("GO when either path passes", () => {
    expect(decide([...photos("extract", 4, 2), ...photos("parse+chat", 0, 0)])).toMatchObject({ verdict: "GO", path: "extract" });
    expect(decide([...photos("extract", 3, 3), ...photos("parse+chat", 5, 2)])).toMatchObject({ verdict: "GO", path: "parse+chat" });
  });
  test("LETTERS-OFF when only tickets pass", () => expect(verdict(photos("extract", 5, 1), photos("parse+chat", 3, 3))).toBe("LETTERS-OFF"));
  test("NO-GO on 3 of 5 tickets", () => expect(verdict(photos("extract", 3, 3), photos("parse+chat", 3, 3))).toBe("NO-GO"));
  test("time limit is 30 s", () => {
    expect(verdict(photos("extract", 5, 3, 30), photos("parse+chat", 0, 0))).toBe("GO");
    expect(verdict(photos("extract", 5, 3, 30.1), photos("parse+chat", 5, 3, 31))).toBe("NO-GO");
  });
  test("real tickets may have one miss, not two", () => {
    const base = [...photos("extract", 5, 3), ...photos("parse+chat", 0, 0)];
    expect(verdict(base, make("real", "extract", "pawn_ticket", 4, 3))).toBe("GO");
    expect(verdict(base, make("real", "extract", "pawn_ticket", 4, 2))).toBe("NO-GO");
  });
  test("failing clean images is NO-GO", () => {
    expect(verdict(make("clean", "extract", "pawn_ticket", 5, 3), make("clean", "parse+chat", "pawn_ticket", 5, 3))).toBe("NO-GO");
  });
  test("perfect clean images alone never give a decision, and cannot rescue bad photos", () => {
    const clean = [...make("clean", "extract", "pawn_ticket", 5, 5), ...make("clean", "extract", "gold_loan_letter", 3, 3)];
    expect(verdict(clean)).toBe("NO DECISION");
    expect(verdict(clean, photos("extract", 2, 3), photos("parse+chat", 2, 3))).toBe("NO-GO");
  });
});
