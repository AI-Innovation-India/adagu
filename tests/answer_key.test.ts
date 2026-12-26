import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { parseIndianDate } from "../lib/rules/dates";
import { formatPaise } from "../lib/rules/interest";
import { letterInterest, type Slab } from "../lib/rules/letter";
import { parseRupeesToPaise } from "../lib/rules/normalise";
import { pawnInterest, redemption } from "../lib/rules/pawn";

const key = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { as_of: string; documents: any[] };
const AS_OF = "2026-12-25";
const paise = (rupees: string | number) => parseRupeesToPaise(String(rupees))!;
/** Fails the test instead of letting a refusal pass unnoticed. */
function figures<T extends { ok: boolean }>(result: T) {
  if (!result.ok) throw new Error(`no figure: ${JSON.stringify(result)}`);
  return result as Extract<T, { ok: true }>;
}

test("the answer key uses the same as-of date and has all 8 documents", () => {
  expect(key.as_of).toBe(AS_OF);
  expect(key.documents.map((d) => d.id)).toEqual(["T1", "T2", "T3", "T4", "T5", "L1", "L2", "L3"]);
});

describe("pawn tickets", () => {
  test.each(key.documents.filter((d) => d.id.startsWith("T")).map((d) => [d.id, d]))("%s", (_id, d) => {
    const { fields: f, computed: want } = d;
    const pawnDate = parseIndianDate(f.date_as_printed)!;
    expect(pawnDate).toBe(f.pawn_date);
    const r = figures(pawnInterest({
      principalPaise: paise(f.principal), rate: f.interest_rate, unit: f.interest_rate_unit,
      pawnDate, asOf: AS_OF, convention: want.interest_rule,
    }));
    expect([r.daysElapsed, r.fullMonths, r.extraDays]).toEqual([want.days_elapsed, want.full_months, want.extra_days]);
    expect(formatPaise(r.interestPaise)).toBe(want.interest_owed);
    expect(formatPaise(r.totalPaise)).toBe(want.total_payable);
    const w = figures(redemption(pawnDate, AS_OF));
    expect([w.deadline, w.daysLeft]).toEqual([want.redemption_deadline, want.days_left_in_window]);
    const status = {
      OPEN: `${w.daysLeft} days left in redemption window`,
      CLOSE: `CLOSE: ${w.daysLeft} days left in redemption window`,
      PAST: `PAST redemption window by ${-w.daysLeft} days`,
    }[w.status];
    expect(status).toBe(want.status);
  });
});

describe("gold loan letters", () => {
  test.each(key.documents.filter((d) => d.id.startsWith("L")).map((d) => [d.id, d]))("%s", (_id, d) => {
    const { fields: f, computed: want } = d;
    const loanDate = parseIndianDate(f.date_as_printed)!;
    expect(loanDate).toBe(f.loan_date);
    const slabs: Slab[] = f.rate_slabs.map((s: any) => ({ withinDays: s.within_days, rate: s.rate, unit: s.unit }));
    const r = figures(letterInterest({
      principalPaise: paise(f.principal), processingFeePaise: paise(f.processing_fee), loanDate, asOf: AS_OF, slabs, slabBasis: "whole_period",
    }));
    expect(r.daysElapsed).toBe(want.days_elapsed);
    expect(formatPaise(r.interestPaise)).toBe(want.interest_owed);
    expect(formatPaise(r.totalPaise)).toBe(want.total_payable);
    expect(formatPaise(r.netPaidOutPaise)).toBe(want.net_disbursed);
    expect(want.tiers.map((t: any) => t.applies).indexOf(true)).toBe(r.slabIndex);
    expect(r.next && { date: r.next.starts, days_from_as_of: r.next.daysUntil }).toEqual(want.next_slab_starts);
  });
});
