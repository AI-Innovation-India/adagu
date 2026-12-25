/** Interest and redemption deadline for a pawn ticket. */
import { addDays, addMonths, daysBetween, isIsoDate, monthsAndDays } from "./dates";
import { annualRate, interestPaise, isPrincipal, problem, type Rate, type RuleResult } from "./interest";

/** How the back of the ticket says interest is counted. The user confirms it. */
export const CONVENTIONS = ["month_part_full", "month_half_15", "annual_daily_365", "monthly_daily_30"] as const;
export type Convention = (typeof CONVENTIONS)[number];

export interface PawnInput extends Rate {
  principalPaise: number;
  pawnDate: string;
  asOf: string;
  /** Null until the user has confirmed it. */
  convention: Convention | null;
}

export interface PawnInterest {
  daysElapsed: number;
  fullMonths: number;
  extraDays: number;
  /** Months charged, for the two month-based conventions. Null when interest is by the day. */
  monthsCharged: number | null;
  interestPaise: number;
  totalPaise: number;
}

export function pawnInterest(input: PawnInput): RuleResult<PawnInterest> {
  const { principalPaise, pawnDate, asOf, convention } = input;
  const annual = annualRate(input);
  if (!annual || !isPrincipal(principalPaise) || !isIsoDate(pawnDate) || !isIsoDate(asOf)) return problem("invalid_input");
  if (asOf < pawnDate) return problem("as_of_before_start");

  const daysElapsed = daysBetween(pawnDate, asOf);
  const { months, days } = monthsAndDays(pawnDate, asOf);
  let monthsCharged: number | null = null;
  let interest: number;
  switch (convention) {
    case "month_part_full":
      monthsCharged = months + (days > 0 ? 1 : 0);
      interest = interestPaise(principalPaise, annual, monthsCharged, 12);
      break;
    case "month_half_15":
      monthsCharged = months + (days === 0 ? 0 : days <= 15 ? 0.5 : 1);
      interest = interestPaise(principalPaise, annual, monthsCharged * 2, 24); // half months keep this whole
      break;
    case "annual_daily_365":
      interest = interestPaise(principalPaise, annual, daysElapsed, 365);
      break;
    case "monthly_daily_30":
      interest = interestPaise(principalPaise, annual, daysElapsed, 12 * 30);
      break;
    default:
      return problem("needs_convention");
  }
  return {
    ok: true, daysElapsed, fullMonths: months, extraDays: days, monthsCharged,
    interestPaise: interest, totalPaise: principalPaise + interest,
  };
}

const CLOSE_DAYS = 30;

export interface Redemption {
  deadline: string;
  /** Days from the as-of date to the deadline. Negative when it has passed. */
  daysLeft: number;
  status: "OPEN" | "CLOSE" | "PAST";
}

/** An agreement can only lengthen the year, so a period of 12 months or less is refused. */
export const isAgreedPeriod = (months: number) => Number.isSafeInteger(months) && months > 12 && months <= 120;

/**
 * Deadline = pawn date + 1 year + 7 days, or pawn date + the period agreed with the shop.
 * No grace days are added to an agreed period, so the date shown is never too late.
 * On the deadline itself 0 days are left and it is still CLOSE.
 */
export function redemption(pawnDate: string, asOf: string, agreedMonths: number | null = null): RuleResult<Redemption> {
  if (!isIsoDate(pawnDate) || !isIsoDate(asOf)) return problem("invalid_input");
  if (agreedMonths !== null && !isAgreedPeriod(agreedMonths)) return problem("invalid_input");
  if (asOf < pawnDate) return problem("as_of_before_start");
  const deadline = agreedMonths === null ? addDays(addMonths(pawnDate, 12), 7) : addMonths(pawnDate, agreedMonths);
  const daysLeft = daysBetween(asOf, deadline);
  return { ok: true, deadline, daysLeft, status: daysLeft < 0 ? "PAST" : daysLeft <= CLOSE_DAYS ? "CLOSE" : "OPEN" };
}
