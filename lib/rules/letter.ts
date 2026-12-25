/** Interest on a finance-company gold loan whose rate depends on when it is paid. */
import { addDays, daysBetween, isIsoDate } from "./dates";
import { annualRate, interestPaise, isPrincipal, problem, type Rate, type RuleResult } from "./interest";

export interface Slab extends Rate {
  /** Last day this rate applies to. Null for the open-ended last slab. */
  withinDays: number | null;
}

export interface LetterInput {
  principalPaise: number;
  processingFeePaise: number;
  loanDate: string;
  asOf: string;
  /** In the order printed, shortest limit first. */
  slabs: Slab[];
}

export interface NextSlab {
  /** First day the next slab's rate applies. */
  starts: string;
  daysUntil: number;
  /** The day before: the last day to pay at the current rate. */
  payBy: string;
  interestIfPaidByPaise: number;
  interestFromStartPaise: number;
  /** True when the next slab's rate is higher than today's. */
  dearer: boolean;
  /** Difference between the two rounded figures above, so the three always add up on screen. */
  savingPaise: number;
}

export interface LetterInterest {
  daysElapsed: number;
  slabIndex: number;
  interestPaise: number;
  totalPaise: number;
  netPaidOutPaise: number;
  /** Null when no later slab is left. */
  next: NextSlab | null;
}

function validSlabs(slabs: Slab[]): boolean {
  let previous = 0;
  return slabs.length > 0 && slabs.every((slab, i) => {
    if (annualRate(slab) === null) return false;
    if (slab.withinDays === null) return i === slabs.length - 1;
    const ascending = Number.isSafeInteger(slab.withinDays) && slab.withinDays > previous;
    previous = slab.withinDays;
    return ascending;
  });
}

export function letterInterest(input: LetterInput): RuleResult<LetterInterest> {
  const { principalPaise, processingFeePaise: fee, loanDate, asOf, slabs } = input;
  const feeOk = Number.isSafeInteger(fee) && fee >= 0 && fee <= principalPaise;
  if (!isPrincipal(principalPaise) || !feeOk || !validSlabs(slabs) || !isIsoDate(loanDate) || !isIsoDate(asOf)) {
    return problem("invalid_input");
  }
  if (asOf < loanDate) return problem("as_of_before_start");

  const daysElapsed = daysBetween(loanDate, asOf);
  const slabIndex = slabs.findIndex((s) => s.withinDays === null || s.withinDays >= daysElapsed);
  if (slabIndex === -1) return problem("past_last_slab");
  // One slab's rate applies to the whole period from the loan date.
  const interestFor = (slab: Slab, days: number) => interestPaise(principalPaise, annualRate(slab)!, days, 365);

  const slab = slabs[slabIndex]!;
  const following = slabs[slabIndex + 1];
  let next: NextSlab | null = null;
  if (slab.withinDays !== null && following) {
    const starts = addDays(loanDate, slab.withinDays + 1);
    const interestIfPaidByPaise = interestFor(slab, slab.withinDays);
    const interestFromStartPaise = interestFor(following, slab.withinDays + 1);
    const [now, later] = [annualRate(slab)!, annualRate(following)!];
    next = {
      dearer: later.num * now.den > now.num * later.den,
      starts, daysUntil: daysBetween(asOf, starts), payBy: addDays(starts, -1),
      interestIfPaidByPaise, interestFromStartPaise, savingPaise: interestFromStartPaise - interestIfPaidByPaise,
    };
  }
  const interest = interestFor(slab, daysElapsed);
  return {
    ok: true, daysElapsed, slabIndex, interestPaise: interest,
    totalPaise: principalPaise + interest, netPaidOutPaise: principalPaise - fee, next,
  };
}
