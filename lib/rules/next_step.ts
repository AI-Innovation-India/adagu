/** What waiting costs: the next date the interest jumps, or how much it grows when it is counted by the day. */
import { addDays, daysBetween } from "./dates";
import { annualRate, interestPaise, type Rate } from "./interest";
import type { LetterInput, LetterInterest } from "./letter";
import { pawnInterest, type PawnInput } from "./pawn";

export interface DatedStep {
  kind: "date";
  /** First day the higher interest applies. */
  starts: string;
  daysUntil: number;
  /** The day before: the last day to pay the lower interest. */
  payBy: string;
  interestIfPaidByPaise: number;
  interestFromStartPaise: number;
  savingPaise: number;
}
export interface DailyStep {
  kind: "daily";
  perDayPaise: number;
  per30DaysPaise: number;
}
export type NextStep = DatedStep | DailyStep;

function daily(principalPaise: number, rate: Rate, yearDays: number): DailyStep | null {
  const annual = annualRate(rate);
  if (!annual) return null;
  const add = (days: number) => interestPaise(principalPaise, annual, days, yearDays);
  return { kind: "daily", perDayPaise: add(1), per30DaysPaise: add(30) };
}

/** Null when the ticket itself cannot be worked out; pawnInterest then names the problem. */
export function pawnNextStep(input: PawnInput): NextStep | null {
  const now = pawnInterest(input);
  if (!now.ok) return null;
  if (now.monthsCharged === null) return daily(input.principalPaise, input, input.convention === "monthly_daily_30" ? 360 : 365);
  // Asks the interest rule itself about each coming day, so the two can never disagree about a month's end.
  for (let days = 1; days <= 32; days++) {
    const starts = addDays(input.asOf, days);
    const then = pawnInterest({ ...input, asOf: starts });
    if (!then.ok) return null;
    if (then.monthsCharged! > now.monthsCharged) {
      return {
        kind: "date", starts, daysUntil: days, payBy: addDays(starts, -1),
        interestIfPaidByPaise: now.interestPaise, interestFromStartPaise: then.interestPaise,
        savingPaise: then.interestPaise - now.interestPaise,
      };
    }
  }
  return null;
}

/**
 * The next dearer slab, when its rate covers the whole period, or daily growth when this rate goes on.
 * Null when 30 more days are not all at this rate, or when the letter does not make clear how it counts.
 */
export function letterNextStep({ principalPaise, slabs, loanDate, asOf }: LetterInput, { slabIndex, next, basis }: LetterInterest): NextStep | null {
  if (!basis) return null;
  if (basis === "whole_period" && next?.dearer) {
    const { starts, daysUntil, payBy, interestIfPaidByPaise, interestFromStartPaise, savingPaise } = next;
    return { kind: "date", starts, daysUntil, payBy, interestIfPaidByPaise: interestIfPaidByPaise!, interestFromStartPaise: interestFromStartPaise!, savingPaise: savingPaise! };
  }
  const slab = slabs[slabIndex]!;
  const lastDay = slab.withinDays;
  if (lastDay !== null && daysBetween(loanDate, asOf) + 30 > lastDay) return null;
  return daily(principalPaise, slab, 365);
}
