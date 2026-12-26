/**
 * This loan at a rate the person was quoted elsewhere: a month's interest from now on, and what the time so
 * far would have cost. Simple interest on the same principal. The rate is the person's own: none is suggested.
 */
import type { Result } from "../app/result";
import { COMPARE, UNIT } from "../app/strings";
import type { Answer } from "./answer";
import { annualRate, formatRupees, interestPaise, type Rate } from "./interest";
import type { RateUnit } from "./normalise";
import { pawnInterest } from "./pawn";
import { spokenPercent, spokenText } from "./tamil_numbers";
import { UNCLEAR } from "./templates_ta";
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
  /** One month's interest from now on, a twelfth of a year's: at the rate this document charges now, and at the quoted one. */
  monthHerePaise: number;
  monthTherePaise: number;
  /** monthHerePaise - monthTherePaise. Below zero when this document is cheaper. */
  monthDifferencePaise: number;
  days: number;
  /** Interest so far on this document. */
  herePaise: number;
  /** The same time at the quoted rate, counted the way this document counts: by the month or by the day. */
  therePaise: number;
  differencePaise: number;
}

export function compareRate(result: Result, quote: Rate): Comparison {
  const { facts, interest, asOf } = result;
  const { principalPaise, startDate } = facts;
  const month = (rate: Rate) => interestPaise(principalPaise, annualRate(rate)!, 1, 12);
  const [monthHerePaise, monthTherePaise] = [month(result.kind === "pawn_ticket" ? result.facts : result.facts.slabs[result.interest.slabIndex]!), month(quote)];
  let therePaise: number;
  if (result.kind === "pawn_ticket") {
    const there = pawnInterest({ principalPaise, pawnDate: startDate, asOf, convention: result.facts.convention, ...quote });
    if (!there.ok) throw new Error(there.problem); // this ticket's own interest was worked out from the same facts
    therePaise = there.interestPaise;
  } else therePaise = interestPaise(principalPaise, annualRate(quote)!, interest.daysElapsed, 365);
  return {
    quote, monthHerePaise, monthTherePaise, monthDifferencePaise: monthHerePaise - monthTherePaise,
    days: interest.daysElapsed, herePaise: interest.interestPaise, therePaise, differencePaise: interest.interestPaise - therePaise,
  };
}

/** What a coming month costs is not known when the letter does not make clear which days a rate covers. */
export const canCompare = (result: Result) => result.kind === "pawn_ticket" || result.interest.basis !== null;

export const wayOf = ({ monthDifferencePaise: d }: Comparison) => (d > 0 ? "less" : d < 0 ? "more" : "same");

/** The comparison as an answer to a question. Our own sentences, never a model's. The first two carry the answer. */
export function comparisonAnswer(result: Result, quote: Rate, onScreen = ""): Answer {
  if (!canCompare(result)) return plainAnswer(onScreen + UNCLEAR.ta, [...(onScreen ? [en("onScreenLetter")] : []), en("ruleUnclear")]);
  const c = compareRate(result, quote);
  const [way, ticket] = [wayOf(c), result.kind === "pawn_ticket"] as const;
  const month = Math.abs(c.monthDifferencePaise);
  const text = [
    onScreen + COMPARE[way].ta.replace("{amount}", formatRupees(month)), COMPARE.atRate.ta,
    ...(c.days > 0 ? [COMPARE[ticket ? "soFarTicket" : "soFarLetter"].ta.replace("{here}", formatRupees(c.herePaise)).replace("{there}", formatRupees(c.therePaise)), COMPARE.owedStays.ta] : []),
    COMPARE.leavesOut.ta, COMPARE.askLender.ta,
  ].join(" ");
  const unit = UNIT[quote.unit].ta;
  return {
    laws: [],
    shown: text.replace("{rate}", `${unit} ${quote.rate}%`),
    spoken: spokenText(text).replace("{rate}", `${unit} ${spokenPercent(quote.rate)}`),
    lines: [
      ...(onScreen ? [en(ticket ? "onScreenTicket" : "onScreenLetter")] : []),
      way === "same" ? en("compareSame") : en(way === "less" ? "compareLess" : "compareMore", { AMOUNT: month }), en("compareRate", { RATE: quote }),
      ...(c.days > 0 ? [en("compareHere", { AMOUNT: c.herePaise }), en("compareThere", { AMOUNT: c.therePaise }), en("compareOwedStays")] : []),
      en("compareLeavesOut"), en("compareAskLender"),
    ],
  };
}

export const plainAnswer = (text: string, lines: Line[]): Answer => ({ shown: text, spoken: spokenText(text), laws: [], lines });
