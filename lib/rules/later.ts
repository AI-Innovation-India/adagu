/**
 * What paying later, or not paying, comes to: the interest and total on another day, and every rate rise,
 * last date and end of the loan on the way. Our own sentences, never a model's, and no amount twice.
 */
import type { ConfirmedLetter, ConfirmedTicket } from "../app/draft";
import type { LetterResult, Result } from "../app/result";
import { LATER } from "../app/strings";
import { date, lawsFor, lawSpeech, rate, rupees, type Answer } from "./answer";
import { addDays } from "./dates";
import type { Value } from "./explanation";
import type { Text } from "./flags";
import { annualRate, type Rate } from "./interest";
import type { LawRow } from "./laws";
import { COMPANY_LOAN, COMPANY_LOAN_SPOKEN } from "./lender";
import { letterInterest } from "./letter";
import { pawnInterest } from "./pawn";
import { STEP_LINES, UNCLEAR } from "./templates_ta";
import { line as en, type Line } from "./translated";

export interface Owed {
  interestPaise: number;
  totalPaise: number;
}

/** The parts of a ticket that decide its interest: all that the voice agent has. */
export type TicketTerms = Pick<ConfirmedTicket, "kind" | "principalPaise" | "startDate" | "rate" | "unit" | "convention">;

/** What is owed if it is paid on another day. Null when the letter gives no rate for that day, or does not make clear how it counts. */
export function owedOn({ facts }: { facts: TicketTerms | ConfirmedLetter }, on: string): Owed | null {
  const worked = facts.kind === "gold_loan_letter"
    ? letterInterest({ ...facts, loanDate: facts.startDate, asOf: on })
    : pawnInterest({ ...facts, pawnDate: facts.startDate, asOf: on });
  return worked.ok && !("basis" in worked && !worked.basis) ? { interestPaise: worked.interestPaise, totalPaise: worked.totalPaise } : null;
}

export interface RateChange {
  /** First day of the new rate. */
  starts: string;
  rate: Rate;
  dearer: boolean;
}

/** Every rate on the letter that starts after its as-of date, in order. */
export function rateChanges({ facts: { slabs, startDate }, interest }: LetterResult): RateChange[] {
  return slabs.slice(interest.slabIndex + 1).map((slab, i) => {
    const before = slabs[interest.slabIndex + i]!;
    const [was, is] = [annualRate(before)!, annualRate(slab)!];
    return { starts: addDays(startDate, before.withinDays! + 1), rate: { rate: slab.rate, unit: slab.unit }, dearer: is.num * was.den > was.num * is.den };
  });
}

/** What a letter's own term on not paying says, in Tamil when we know its words. Anything else is only quoted. */
function defaultTerm(clause: string): { value: Value; en: Line } {
  const words = clause.replace(/\.$/, "");
  const auctions = /\b(?:may|can|will|shall|(?:entitled|right|free) to)\s+(?:be\s+)?auction/i.test(clause);
  const says = auctions ? (/\bafter\b[^.]*\bnotice\b/i.test(clause) ? LATER.auctionAfterNotice.ta : LATER.auction.ta) : null;
  return {
    value: { shown: says ? `${says} (“${words}”)` : `“${words}”`, spoken: says ?? LATER.readIt.ta },
    en: en(auctions ? "defaultAuction" : "defaultOther", {}, words),
  };
}

export interface LaterQuestion {
  /** The days asked about, in order, none before the as-of date. */
  dates: string[];
  /** Asks what happens if it is not paid. */
  unpaid: boolean;
  /** Also asks for today's amount. */
  today?: boolean;
  /** Asks whether that closes the loan. */
  closes?: boolean;
  /** Asks how much more it will be. */
  more?: boolean;
  /** Opens by naming the paper on the screen. */
  onScreen?: string;
}

export function laterAnswer(result: Result, { dates, unpaid, today, closes, more, onScreen = "" }: LaterQuestion): Answer {
  const parts: { shown: string; spoken: string }[] = [];
  const lines: Line[] = onScreen ? [en(result.kind === "pawn_ticket" ? "onScreenTicket" : "onScreenLetter")] : [];
  const add = ({ ta }: Text, values: Record<string, Value>, ...english: Line[]) => {
    const say = (as: keyof Value) => ta.replace(/\{(\w+)\}/g, (_, name: string) => values[name]![as]);
    parts.push({ shown: say("shown"), spoken: say("spoken") });
    lines.push(...english);
  };
  const { asOf, step } = result;
  const last = dates.at(-1) ?? asOf;

  // When the letter's rule is not clear, that is said once, in place of every amount and rate of a later day.
  const unclear = result.kind === "gold_loan_letter" && !result.interest.basis;
  let saidUnclear = false;
  const sayUnclear = () => {
    if (!saidUnclear) add(UNCLEAR, {}, en("ruleUnclear"));
    saidUnclear = true;
  };
  // An amount is said once. A day that comes to one already said is called the same.
  const said = new Set<number>();
  const owe = (on: string) => {
    if (unclear) return sayUnclear();
    const owed = owedOn(result, on);
    if (!owed) return add(LATER.noRate, { DATE: date(on) }, en("noRateThen", { DATE: on }));
    if (said.has(owed.totalPaise)) return add(LATER.same, { DATE: date(on) }, en("sameAmount", { DATE: on }));
    said.add(owed.totalPaise);
    const now = result.interest.interestPaise;
    const extra = more && on === last ? owed.interestPaise - now : 0;
    // Both amounts, and then the difference, so that it cannot be taken for one of them.
    if (extra > 0) add(LATER.interestNow, { NOW: rupees(now) }, en("interest", { AMOUNT: now }));
    add(LATER.onDate, { DATE: date(on), INTEREST: rupees(owed.interestPaise), TOTAL: rupees(owed.totalPaise) },
      en("nextMonthInterest", { DATE: on, AMOUNT: owed.interestPaise }), en("nextMonthTotal", { AMOUNT: owed.totalPaise }));
    if (extra > 0) add(LATER.more, { MORE: rupees(extra) }, en("moreThanNow", { AMOUNT: extra }));
  };
  const amounts = () => {
    if (today || dates.includes(asOf)) {
      const { totalPaise } = result.interest;
      said.add(totalPaise);
      add(LATER.today, { TOTAL: rupees(totalPaise) }, en("total", { AMOUNT: totalPaise }));
    }
    dates.filter((d) => d !== asOf).forEach(owe);
    if (closes) add(LATER.closes, {}, en("clearsLoan"), en("askOtherCharges"));
    // The last day before the interest goes up, unless its amount is already there. Interest by the day has no such day.
    const payBy = step?.kind === "date" ? step.payBy : null;
    if (payBy && dates.length > 0 && !said.has(owedOn(result, payBy)!.totalPaise)) owe(payBy);
  };

  let laws: LawRow[] = [];
  if (result.kind === "gold_loan_letter") {
    const { basis } = result.interest;
    /** The next new rate, and every other one that starts by the last day asked about. */
    const changes = () => unclear ? sayUnclear() : rateChanges(result).filter(({ starts }, i) => i === 0 || starts <= last).forEach(({ starts, rate: r, dearer }) => {
      const before = addDays(starts, -1);
      if (basis === "whole_period" && dearer) return add(LATER.whole, { DATE: date(before), RATE: rate(r) }, en("wholePeriodRate", { DATE: before, RATE: r }));
      add(basis === "new_days" ? LATER.newDays : LATER.other, { DATE: date(starts), RATE: rate(r) }, en(dearer ? "higherRate" : "nextRate", { DATE: starts }), en("thatRate", { RATE: r }));
    });
    if (unpaid) {
      add(LATER.grows, {}, en("growsDaily"));
      changes();
      amounts();
    } else {
      amounts();
      changes();
    }
    const { maturity: end, facts: { defaultClause } } = result;
    if (unpaid || (end && last > end.date)) {
      if (end) add(end.daysLeft < 0 ? LATER.ended : LATER.ends, { DATE: date(end.date) }, en(end.daysLeft < 0 ? "maturityPassed" : "maturity", { DATE: end.date }));
      if (defaultClause) {
        const term = defaultTerm(defaultClause);
        add(LATER.letterSays, { CLAUSE: term.value }, term.en);
      } else if (defaultClause === null) add(LATER.notSaid, {}, en("letterSilent"));
      else add(LATER.seeTerms, {}, en("seeTerms")); // read before Adagu asked for this term
    }
  } else {
    // On a ticket the last date comes first: after it the jewel can be auctioned.
    if (result.window && (unpaid || last > result.window.deadline)) {
      const { deadline, daysLeft } = result.window;
      if (daysLeft < 0) add(LATER.redeemPassed, { DATE: date(deadline) }, en("deadlinePassed", { DATE: deadline }));
      else add(STEP_LINES.before_deadline, { DEADLINE: date(deadline) }, en("beforeDeadline", { DATE: deadline }));
      // What an auction needs, and the notice before it. Past the last date, that the jewel can still be redeemed.
      const wanted = [daysLeft < 0 ? "act-11-2" : "act-12-1", "rule-12-7-v"];
      laws = lawsFor(result).filter((row) => wanted.includes(row.id));
    }
    if (dates.length === 0 && step?.kind === "daily") add(LATER.perMonth, { AMOUNT: rupees(step.per30DaysPaise) }, en("inAMonth", { AMOUNT: step.per30DaysPaise }));
    if (dates.length === 0 && step?.kind === "date") add(LATER.interestThen, { DATE: date(step.starts), AMOUNT: rupees(step.interestFromStartPaise) }, en("interestLater", { DATE: step.starts, AMOUNT: step.interestFromStartPaise }));
    amounts();
    if (!result.window) {
      parts.push({ shown: COMPANY_LOAN.ta, spoken: COMPANY_LOAN_SPOKEN });
      lines.push(en("companyLoan"), en("companyTerms"));
    }
  }

  const all = (as: keyof Value) => onScreen + parts.map((p) => p[as]).join(" ");
  return { shown: all("shown"), spoken: [all("spoken"), ...(laws.length > 0 ? [lawSpeech(laws)] : [])].join(" "), laws, lines };
}
