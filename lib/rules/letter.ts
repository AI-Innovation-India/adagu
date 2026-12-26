/** Interest on a finance-company gold loan whose rate depends on when it is paid. */
import { addDays, addMonths, daysBetween, isIsoDate, monthsAndDays } from "./dates";
import { annualRate, interestPaise, isPrincipal, problem, type Rate, type RuleResult } from "./interest";
import type { Period } from "./normalise";

export interface Slab extends Rate {
  /** Last day this rate applies to. Null for the open-ended last slab. */
  withinDays: number | null;
}

/**
 * Which days a slab's rate covers. whole_period: the rate of the slab it is paid in, on every day from the
 * loan date. new_days: each day at the rate of the slab that day falls in.
 */
export const SLAB_BASES = ["whole_period", "new_days"] as const;
export type SlabBasis = (typeof SLAB_BASES)[number];

export interface LetterInput {
  principalPaise: number;
  processingFeePaise: number;
  loanDate: string;
  asOf: string;
  /** In the order printed, shortest limit first. */
  slabs: Slab[];
  /** From the letter's own sentence, by slabBasisOf. Null: it does not make it clear. */
  slabBasis: SlabBasis | null;
}

export interface NextSlab {
  /** First day the next slab's rate applies. */
  starts: string;
  daysUntil: number;
  /** The day before: the last day to pay at the current rate. */
  payBy: string;
  /** The interest on those two days. Null when the letter does not make clear how it is counted. */
  interestIfPaidByPaise: number | null;
  interestFromStartPaise: number | null;
  /** True when the next slab's rate is higher than today's. */
  dearer: boolean;
  /** Difference between the two rounded figures above, so the three always add up on screen. Null unless the new rate covers the whole period: otherwise nothing jumps. */
  savingPaise: number | null;
}

export interface LetterInterest {
  /** Null: not clear from the letter, so no amount for a later day may be shown. One rate for every day is always clear. */
  basis: SlabBasis | null;
  /** The days counted at each slab's rate, in order. One entry unless only new days get a new rate. */
  parts: { slabIndex: number; days: number }[];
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
  const basis = slabs.length === 1 ? "whole_period" : input.slabBasis;
  const partsOf = (index: number, days: number) => basis !== "new_days" ? [{ slabIndex: index, days }]
    : slabs.slice(0, index + 1).map((_, i) => {
      const before = i === 0 ? 0 : slabs[i - 1]!.withinDays!;
      return { slabIndex: i, days: (i === index ? days : slabs[i]!.withinDays!) - before };
    });
  /** The exact fractions are added first, so a sum over slabs is still rounded only once. */
  const interestFor = (index: number, days: number) => {
    const sum = partsOf(index, days).reduce((so, part) => {
      const { num, den } = annualRate(slabs[part.slabIndex]!)!;
      return { num: so.num * den + num * BigInt(part.days) * so.den, den: so.den * den };
    }, { num: 0n, den: 1n });
    return interestPaise(principalPaise, sum, 1, 365);
  };

  const slab = slabs[slabIndex]!;
  const following = slabs[slabIndex + 1];
  let next: NextSlab | null = null;
  if (slab.withinDays !== null && following) {
    const starts = addDays(loanDate, slab.withinDays + 1);
    const [paidBy, fromStart] = basis ? [interestFor(slabIndex, slab.withinDays), interestFor(slabIndex + 1, slab.withinDays + 1)] : [null, null];
    const [now, later] = [annualRate(slab)!, annualRate(following)!];
    next = {
      dearer: later.num * now.den > now.num * later.den,
      starts, daysUntil: daysBetween(asOf, starts), payBy: addDays(starts, -1),
      interestIfPaidByPaise: paidBy, interestFromStartPaise: fromStart, savingPaise: basis === "whole_period" ? fromStart! - paidBy! : null,
    };
  }
  const interest = interestFor(slabIndex, daysElapsed);
  return {
    ok: true, basis, parts: partsOf(slabIndex, daysElapsed), daysElapsed, slabIndex, interestPaise: interest,
    totalPaise: principalPaise + interest, netPaidOutPaise: principalPaise - fee, next,
  };
}

// ---- which days a rate covers, in the letter's own words ----

const ALL = "(?:whole|entire|full)(?:\\s+of\\s+the)?\\s+(?:loan\\s+)?(?:period|tenure|term|duration)\\b(?!\\s+of\\s+(?:the|each|that)\\s+slab)";
const LOAN_DAY = "from\\s+the\\s+(?:date|day)\\s+of\\s+(?:the\\s+)?(?:loan|disbursement|disbursal)\\b";
const re = (...any: string[]) => new RegExp(any.join("|"), "iu");
/** "Not to the whole period", "not only for the new days": taken out first, so what is denied is not read as said. */
const DENIED = new RegExp([
  `\\bnot\\s+(?:be\\s+)?(?:(?:appl\\w*|charged|payable|levied)\\s+)?(?:(?:to|for|on|over)\\s+)?(?:the\\s+)?(?:${ALL}|${LOAN_DAY})`,
  "\\bnot\\s+(?:only|just)\\b[^.;,]*\\bdays\\b[^.;,]*",
  "முழு\\S*\\s+(?:கடன்\\s+)?கால\\S*[^.;,]{0,20}(?:அல்ல|இல்லை|பொருந்தாது|கிடையாது)",
].join("|"), "giu");
const WHOLE = re(
  `\\b(?:to|for|over|on|throughout|during)\\s+(?:the\\s+)?${ALL}`,
  `\\b(?:higher|next|new|applicable|revised|increased)\\s[^.;,]*\\b(?:slab|rate|interest)\\b[^.;,]*(?<!\\b(?:days?|months?)\\s)${LOAN_DAY}`,
  "\\bretrospective(?:ly)?\\b",
  "முழு\\S*\\s+(?:கடன்\\s+)?கால\\S*த்து",
  // Not "within 90 days from the loan date", which only says how the days are counted.
  "கடன்\\s+(?:(?:வாங்கிய|எடுத்த)\\s+)?(?:தேதி|நா)\\S*(?:\\s*முதல்|\\S*இருந்\\S*|யிலிருந்\\S*|ளிலிருந்\\S*)(?!\\S*\\s*\\d)[^.;]*விகித",
);
const NEW_DAYS = re(
  "\\b(?:to|for|on)\\s+(?:only\\s+)?(?:the\\s+)?(?:[a-z]+\\s+)?days\\s+(?:only\\s+)?(?:after|beyond|exceeding|in\\s+excess|falling|(?:in|within)\\s+(?:that|each|the)\\s+slab)\\b",
  "\\b(?:to|for|on)\\s+(?:only\\s+)?(?:the\\s+)?(?:new|remaining|subsequent|additional|extra|further|balance)\\s+(?:days|period)\\b",
  "\\b(?:each|every)\\s+day\\b[^.;]*\\bslab\\b[^.;]*\\bfalls?\\b",
  "(?:கூடுதல்|மீதி|மீதமுள்ள|பிந்தைய|புதிய|அடுத்த)\\s*நாட்களு",
  "(?<!\\d\\s*)நாட்களுக்கு\\s*மட்டு",
);
/** Null unless the sentence says one of the two and not the other: then no amount for a later day is worked out. */
export function slabBasisOf(rule: string | null | undefined): SlabBasis | null {
  const said = (rule ?? "").normalize("NFC").replace(/\s+/gu, " ").replace(DENIED, " ");
  const [whole, newDays] = [WHOLE.test(said), NEW_DAYS.test(said)];
  return whole === newDays ? null : whole ? "whole_period" : "new_days";
}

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
export function monthInterest(input: LetterInput, { slabIndex, basis, interestPaise: soFar }: LetterInterest): MonthInterest {
  const { principalPaise, loanDate, asOf, slabs } = input;
  const { months, days } = monthsAndDays(loanDate, asOf);
  const from = addMonths(loanDate, days === 0 && months > 0 ? months - 1 : months);
  const rate = annualRate(slabs[slabIndex]!)!;
  // With a new rate on new days only, the month can hold two rates: what the month has added is the difference.
  const before = basis === "new_days" ? letterInterest({ ...input, asOf: from }) : null;
  return {
    from, soFarPaise: before?.ok ? soFar - before.interestPaise : interestPaise(principalPaise, rate, daysBetween(from, asOf), 365),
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
/** Null when the letter does not give a rate for that day, or does not make clear which days a rate covers. */
export function nextMonth(input: LetterInput): NextMonth | null {
  const date = addMonths(input.asOf, 1);
  const then = letterInterest({ ...input, asOf: date });
  if (!then.ok || !then.basis) return null;
  const { withinDays } = input.slabs[then.slabIndex]!;
  return { date, interestPaise: then.interestPaise, slabIndex: then.slabIndex, rateUntil: withinDays === null ? null : addDays(input.loanDate, withinDays) };
}
