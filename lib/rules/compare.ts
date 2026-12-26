/**
 * What this loan's days would have cost at a rate the person was quoted elsewhere. Simple interest on the
 * same principal for the same days, a year taken as 365 days. The rate is the person's own: none is suggested.
 */
import type { Result } from "../app/result";
import { COMPARE, UNIT } from "../app/strings";
import type { Answer } from "./answer";
import { annualRate, formatRupees, interestPaise, type Rate } from "./interest";
import type { RateUnit } from "./normalise";
import { spokenPercent, spokenText } from "./tamil_numbers";
import { clean } from "./text";
import { line as en, type Line } from "./translated";

/** A year, in tenths of a per cent: 0.1% to 60%. A monthly rate counts 12 times first. */
const [LEAST, MOST] = [1n, 600n];

/** The typed rate as exact decimal text, or null if it is not a number from 0.1% to 60% a year. */
export function quotedRate(text: string, unit: RateUnit): Rate | null {
  const m = clean(text).replace(/ ?%$/, "").match(/^(\d{0,3})(?:\.(\d{1,4}))?$/);
  if (!m || (!m[1] && !m[2])) return null;
  const [whole, part] = [(m[1] ?? "").replace(/^0+(?=\d)/, "") || "0", (m[2] ?? "").replace(/0+$/, "")];
  const rate: Rate = { rate: part ? `${whole}.${part}` : whole, unit };
  const annual = annualRate(rate);
  if (!annual) return null;
  const thousand = annual.num * 1000n;
  return thousand >= LEAST * annual.den && thousand <= MOST * annual.den ? rate : null;
}

export interface Comparison {
  quote: Rate;
  days: number;
  /** Interest for these days at the quoted rate. */
  therePaise: number;
  /** Interest this document charges for them. */
  herePaise: number;
  /** herePaise - therePaise, so the three always add up on screen. Below zero when this document is cheaper. */
  differencePaise: number;
  /** This ticket charges by the month, and the comparison counts days. */
  byMonth: boolean;
}

/** Null on the day the loan was taken, when there is nothing to compare yet. */
export function compareRate({ facts, interest }: Result, quote: Rate): Comparison | null {
  const days = interest.daysElapsed;
  if (days === 0) return null;
  const therePaise = interestPaise(facts.principalPaise, annualRate(quote)!, days, 365);
  return {
    quote, days, therePaise, herePaise: interest.interestPaise, differencePaise: interest.interestPaise - therePaise,
    byMonth: "monthsCharged" in interest && interest.monthsCharged !== null,
  };
}

/** The comparison as an answer to a question. Our own sentences, never a model's. */
export function comparisonAnswer(result: Result, quote: Rate, onScreen = ""): Answer {
  const c = compareRate(result, quote);
  if (!c) return plainAnswer(COMPARE.noDays.ta, [en("compareNoDays")]);
  const way = c.differencePaise > 0 ? "less" : c.differencePaise < 0 ? "more" : "same";
  const text = [
    `${onScreen}{RATE} வட்டி என்றால், இதே ${c.days} ${c.days === 1 ? "நாளுக்கு" : "நாட்களுக்கு"} வட்டி ${formatRupees(c.therePaise)}.`,
    `இந்த${result.kind === "pawn_ticket" ? "ச் சீட்டின்படி" : "க் கடிதத்தின்படி"} வட்டி ${formatRupees(c.herePaise)}.`,
    way === "same" ? "இரண்டும் ஒன்றே." : `அங்கே ${formatRupees(Math.abs(c.differencePaise))} ${way === "less" ? "குறைவு" : "அதிகம்"}.`,
    ...(c.byMonth ? [COMPARE.byMonth.ta] : []), COMPARE.owedStays.ta, COMPARE.leavesOut.ta, COMPARE.askLender.ta,
  ].join(" ");
  const unit = UNIT[quote.unit].ta;
  const difference = { AMOUNT: Math.abs(c.differencePaise) };
  return {
    laws: [],
    shown: text.replace("{RATE}", `${unit} ${quote.rate}%`),
    spoken: spokenText(text).replace("{RATE}", `${unit} ${spokenPercent(quote.rate)}`),
    lines: [
      ...(onScreen ? [en(result.kind === "pawn_ticket" ? "onScreenTicket" : "onScreenLetter")] : []),
      en("compareRate", { RATE: quote }), en("compareThere", { DAYS: c.days, AMOUNT: c.therePaise }), en("compareHere", { AMOUNT: c.herePaise }),
      way === "same" ? en("compareSame") : en(way === "less" ? "compareLess" : "compareMore", difference),
      ...(c.byMonth ? [en("compareByMonth")] : []), en("compareOwedStays"), en("compareLeavesOut"), en("compareAskLender"),
    ],
  };
}

export const plainAnswer = (text: string, lines: Line[]): Answer => ({ shown: text, spoken: spokenText(text), laws: [], lines });
