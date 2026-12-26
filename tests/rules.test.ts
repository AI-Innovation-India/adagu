import { describe, expect, test } from "vitest";
import { addDays, addMonths, daysBetween, monthsAndDays, parseIndianDate } from "../lib/rules/dates";
import { annualRate, formatPaise, interestPaise } from "../lib/rules/interest";
import { letterInterest, type LetterInput } from "../lib/rules/letter";
import { pawnInterest, redemption, type PawnInput } from "../lib/rules/pawn";

describe("dates", () => {
  test("02/01/2026 is 2 January, not 1 February", () => expect(parseIndianDate("02/01/2026")).toBe("2026-01-02"));
  test.each([
    ["2026-01-31", 1, "2026-02-28"], ["2028-01-31", 1, "2028-02-29"], ["2026-01-31", 2, "2026-03-31"],
    ["2028-02-29", 12, "2029-02-28"], ["2028-02-29", 48, "2032-02-29"], ["2026-10-31", 4, "2027-02-28"], ["2026-12-15", 1, "2027-01-15"],
  ])("%s + %i months", (d, n, want) => expect(addMonths(d, n)).toBe(want));
  test("days across a leap day", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-02-28", "2026-03-01")).toBe(1);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  test.each([
    ["2026-01-31", "2026-02-28", 1, 0], ["2026-01-31", "2026-03-01", 1, 1], ["2026-01-31", "2026-03-30", 1, 30],
    ["2026-01-31", "2026-03-31", 2, 0], ["2026-05-10", "2026-05-10", 0, 0], ["2025-12-20", "2026-01-19", 0, 30],
  ])("%s to %s", (a, b, months, days) => expect(monthsAndDays(a, b)).toEqual({ months, days }));
  test("an impossible date throws", () => expect(() => daysBetween("2026-02-30", "2026-03-01")).toThrow());
});

describe("rounding", () => {
  test("half a paisa rounds up, once, at the end", () => {
    const one = annualRate({ rate: "1", unit: "per_annum" })!;
    expect(interestPaise(50, one, 1, 1)).toBe(1); // exactly 0.5 paisa
    expect(interestPaise(49, one, 1, 1)).toBe(0);
    expect(interestPaise(150, one, 1, 1)).toBe(2); // 1.5
  });
  test("format", () => expect([0, 5, 281250, -124].map(formatPaise)).toEqual(["0.00", "0.05", "2812.50", "-1.24"]));
});

const ticket: PawnInput = {
  principalPaise: 10_000_00, rate: "2", unit: "per_month", pawnDate: "2026-01-10", asOf: "2026-03-10", convention: "month_half_15",
};
const interest = (change: Partial<PawnInput>) => {
  const r = pawnInterest({ ...ticket, ...change });
  return r.ok ? formatPaise(r.interestPaise) : r.problem;
};

describe("pawn interest", () => {
  // Two full months to 10 March, then 0, 1, 15 and 16 days more, at 200 rupees a month.
  test.each([
    ["2026-03-10", "400.00", "400.00"], ["2026-03-11", "500.00", "600.00"],
    ["2026-03-25", "500.00", "600.00"], ["2026-03-26", "600.00", "600.00"],
  ])("as of %s", (asOf, half, full) => {
    expect(interest({ asOf })).toBe(half);
    expect(interest({ asOf, convention: "month_part_full" })).toBe(full);
  });
  test("by the day", () => {
    expect(interest({ rate: "18", unit: "per_annum", convention: "annual_daily_365", asOf: "2027-01-10" })).toBe("1800.00");
    expect(interest({ convention: "monthly_daily_30", asOf: "2026-02-09" })).toBe("200.00");
  });
  test("a leap day is charged as a day", () => {
    const leap = { pawnDate: "2028-02-28", asOf: "2028-03-01", convention: "monthly_daily_30" } as const;
    expect(interest(leap)).toBe("13.33"); // 2 days
  });
  test("the same yearly and monthly rate give the same interest", () => {
    for (const convention of ["month_part_full", "month_half_15", "annual_daily_365", "monthly_daily_30"] as const)
      expect(interest({ convention, asOf: "2026-04-02", rate: "24", unit: "per_annum" })).toBe(interest({ convention, asOf: "2026-04-02" }));
  });
  test("no convention means no figure", () => {
    expect(pawnInterest({ ...ticket, convention: null })).toEqual({ ok: false, problem: "needs_convention" });
    expect(pawnInterest({ ...ticket, convention: "something" as never })).toEqual({ ok: false, problem: "needs_convention" });
  });
  test("as-of before the pawn date is an error with no figure", () => {
    expect(pawnInterest({ ...ticket, asOf: "2026-01-09" })).toEqual({ ok: false, problem: "as_of_before_start" });
    expect(redemption("2026-01-10", "2026-01-09")).toEqual({ ok: false, problem: "as_of_before_start" });
  });
  test.each([{ rate: "" }, { rate: "0" }, { rate: "-2" }, { rate: "2%" }, { principalPaise: 0 }, { principalPaise: 10.5 }, { pawnDate: "10/01/2026" }])(
    "bad input %j", (change) => expect(interest(change)).toBe("invalid_input"));
});

describe("redemption", () => {
  // Pawned 2 Jan 2026: the deadline is 9 Jan 2027.
  test.each([
    ["2026-12-09", 31, "OPEN"], ["2026-12-10", 30, "CLOSE"], ["2027-01-09", 0, "CLOSE"], ["2027-01-10", -1, "PAST"],
  ])("as of %s", (asOf, daysLeft, status) =>
    expect(redemption("2026-01-02", asOf)).toEqual({ ok: true, deadline: "2027-01-09", daysLeft, status }));
  test("pawned on 29 February", () => expect(redemption("2028-02-29", "2028-03-01")).toMatchObject({ deadline: "2029-03-07" }));
});

const letter: LetterInput = {
  principalPaise: 36_500_00, processingFeePaise: 100_00, loanDate: "2026-01-01", asOf: "2026-04-01", slabBasis: "whole_period",
  slabs: [
    { withinDays: 90, rate: "1", unit: "per_month" }, { withinDays: 180, rate: "18", unit: "per_annum" }, { withinDays: null, rate: "24", unit: "per_annum" },
  ],
};

describe("gold loan slabs", () => {
  test("day 90 is still in the 90-day slab, day 91 is not", () => {
    expect(letterInterest(letter)).toMatchObject({ ok: true, daysElapsed: 90, slabIndex: 0, interestPaise: 1080_00, netPaidOutPaise: 36_400_00 });
    expect(letterInterest({ ...letter, asOf: "2026-04-02" })).toMatchObject({ daysElapsed: 91, slabIndex: 1, interestPaise: 1638_00 });
  });
  test("what paying before the next slab saves", () => {
    expect(letterInterest(letter)).toMatchObject({
      next: { starts: "2026-04-02", daysUntil: 1, payBy: "2026-04-01", interestIfPaidByPaise: 1080_00, interestFromStartPaise: 1638_00, savingPaise: 558_00 },
    });
  });
  test("the last slab has nothing after it", () => expect(letterInterest({ ...letter, asOf: "2026-12-31" })).toMatchObject({ slabIndex: 2, next: null }));
  test("as-of before the loan date is an error with no figure", () =>
    expect(letterInterest({ ...letter, asOf: "2025-12-31" })).toEqual({ ok: false, problem: "as_of_before_start" }));
  test("past the last limit with no open slab gives no figure", () =>
    expect(letterInterest({ ...letter, slabs: letter.slabs.slice(0, 2), asOf: "2026-12-31" })).toEqual({ ok: false, problem: "past_last_slab" }));
  test("slabs out of order, an early open slab, no slabs, or a fee above the loan are refused", () => {
    const [a, b, c] = letter.slabs as [any, any, any];
    for (const slabs of [[b, a, c], [c, a], [], [a, a]]) expect(letterInterest({ ...letter, slabs })).toEqual({ ok: false, problem: "invalid_input" });
    expect(letterInterest({ ...letter, processingFeePaise: 36_501_00 })).toEqual({ ok: false, problem: "invalid_input" });
  });
});
