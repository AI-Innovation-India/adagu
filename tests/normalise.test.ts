import { describe, expect, test } from "vitest";
import { parseIndianDate } from "../lib/rules/dates";
import { parseDayLimit, parsePeriod, parseRateNumber, parseRateUnit, parseRupeesToPaise } from "../lib/rules/normalise";

describe("dates", () => {
  test.each([
    ["17-08-2026", "2026-08-17"],
    ["02/01/2026", "2026-01-02"],
    ["10.11.2025", "2025-11-10"],
    ["04 Mar 2026", "2026-03-04"],
    ["20 ஜூன் 2026", "2026-06-20"],
    ["20 ஜுன் 2026", "2026-06-20"],
    ["௨௦ ஜூன் ௨௦௨௬", "2026-06-20"],
    ["14th February, 2026", "2026-02-14"],
    ["March 4, 2026", "2026-03-04"],
    ["2/1/26", "2026-01-02"],
    ["2026-08-17", "2026-08-17"],
    ["29/02/2028", "2028-02-29"],
  ])("%s", (text, want) => expect(parseIndianDate(text)).toBe(want));
  test.each(["31/02/2026", "01/13/2026", "20 Foo 2026", "", "tomorrow", null])("rejects %s", (text) =>
    expect(parseIndianDate(text)).toBeNull());
});

describe("money", () => {
  test.each([
    ["45,000/-", 4500000], ["28,500/-", 2850000], ["12,000.00", 1200000], ["₹ 86,000.00", 8600000],
    ["Rs. 2,40,000/-", 24000000], ["377.50", 37750], ["Rs. 1200", 120000], ["ரூ. 75,500", 7550000], ["0", 0], ["0.5", 50],
  ])("%s", (text, want) => expect(parseRupeesToPaise(text)).toBe(want));
  test.each(["28,50", "12.345", "45,000 or 54,000", "forty", "", null])("rejects %s", (text) =>
    expect(parseRupeesToPaise(text)).toBeNull());
});

describe("rates", () => {
  test.each([["1.25%", "1.25"], ["13.50", "13.5"], ["14", "14"], ["20", "20"], ["2.0", "2"], ["மாதம் 1.5% / 1.5%", "1.5"]])(
    "%s", (text, want) => expect(parseRateNumber(text)).toBe(want));
  test("two different numbers are not a rate", () => expect(parseRateNumber("14% 18%")).toBeNull());
  test.each([
    ["மாதம் / per month", "per_month"], ["P.M.", "per_month"], ["pm", "per_month"], ["p.a. (ஆண்டுக்கு)", "per_annum"],
    ["per annum", "per_annum"], ["% p.a.", "per_annum"], ["per month, 15% per annum", null], ["%", null], [null, null],
  ])("unit %s", (text, want) => expect(parseRateUnit(text)).toBe(want));
});

test.each([
  ["90 days", 90], ["90 days / 90 நாள்", 90], ["31 - 90 days", 90], ["Within 30 days", 30],
  ["Above 180 days", null], ["Above 180 days / 180 நாளுக்கு மேல்", null], ["30 days 90 days", undefined], ["", undefined], [null, undefined],
])("day limit %s", (text, want) => expect(parseDayLimit(text)).toBe(want));

test("loan periods", () => {
  const n = (n: number, unit = "month") => ({ n, unit });
  expect(["12 months", "12", "1 year", "365 days", "12 மாதம்", "2 ஆண்டுகள்", "12 months / 12 மாதங்கள்", "180 நாள்"].map(parsePeriod)).toEqual([n(12), n(12), n(12), n(365, "day"), n(12), n(24), n(12), n(180, "day")]);
  for (const bad of ["", "months", "0 months", "12 months / 6 மாதம்", "400 months", "till closure", "12-24 months"]) expect(parsePeriod(bad), bad).toBeUndefined();
});
