/** Interest on a finance-company gold loan whose rate depends on when it is paid. */
import { addDays, addMonths, daysBetween, isIsoDate, monthsAndDays } from "./dates";
import { annualRate, interestPaise, isPrincipal, problem, type Rate, type RuleResult } from "./interest";
import type { Period } from "./normalise";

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

const WHOLE = /\b(?:whole|entire|full)\s+(?:loan\s+)?(?:period|tenure|term)\b|\bfrom the (?:date|day) of (?:the )?(?:loan|disbursement)|முழு\S*\s+(?:கடன்\s+)?கால|கடன்\s+(?:வாங்கிய\s+|எடுத்த\s+)?(?:தேதி|நா)\S*\s*(?:இருந்|முதல்)|கடன்\s+தேதியிலிருந்/iu;
const NEW_DAYS_ONLY = /\bnot\s+(?:be\s+)?(?:appl\w*|charged)\s+(?:to|for|on|from)\s+the\s+(?:whole|entire|full|date|day)|\bonly\s+(?:to|for|on)\s+(?:the\s+)?(?:\w+\s+)?days\b|\b(?:remaining|subsequent|additional|extra|further)\s+(?:days|period)|\bdays\s+(?:after|beyond)|(?:கூடுதல்|மீதி|பிந்தைய|அடுத்த)\s*நாட்/iu;
/** True only when the letter's own sentence says that a rate covers every day from the loan date. */
export const coversWholePeriod = (rule: string | null | undefined) => Boolean(rule && WHOLE.test(rule) && !NEW_DAYS_ONLY.test(rule));

export interface Maturity {
  date: string;
  /** Negative once it has passed. */
  daysLeft: number;
}
/** The day the period printed on the letter ends. */
export function maturity(loanDate: string, asOf: string, { n, unit }: Period): Maturity {
  const date = unit === "month" ? addMonths(loanDate, n) : addDays(loanDate, n);
  return { date, daysLeft: daysBetween(asOf, date) };
}

export interface MonthInterest {
  /** The same day of the month as the loan date. */
  from: string;
  /** From that day up to the as-of date, at the rate that applies now. */
  soFarPaise: number;
  /** 30 days at the rate that applies now. */
  per30DaysPaise: number;
}
/** Interest of the loan's current month alone. On the day a month ends, it is that month's. */
export function monthInterest({ principalPaise, loanDate, asOf, slabs }: LetterInput, { slabIndex }: LetterInterest): MonthInterest {
  const { months, days } = monthsAndDays(loanDate, asOf);
  const from = addMonths(loanDate, days === 0 && months > 0 ? months - 1 : months);
  const rate = annualRate(slabs[slabIndex]!)!;
  return {
    from, soFarPaise: interestPaise(principalPaise, rate, daysBetween(from, asOf), 365),
    per30DaysPaise: interestPaise(principalPaise, rate, 30, 365),
  };
}

export interface NextMonth {
  /** The same day, one month from the as-of date. */
  date: string;
  interestPaise: number;
  slabIndex: number;
  /** Last day of the rate that applies on that date. Null for the last slab. */
  rateUntil: string | null;
}
/** Null when the letter does not give a rate for that day. */
export function nextMonth(input: LetterInput): NextMonth | null {
  const date = addMonths(input.asOf, 1);
  const then = letterInterest({ ...input, asOf: date });
  if (!then.ok) return null;
  const { withinDays } = input.slabs[then.slabIndex]!;
  return { date, interestPaise: then.interestPaise, slabIndex: then.slabIndex, rateUntil: withinDays === null ? null : addDays(input.loanDate, withinDays) };
}
