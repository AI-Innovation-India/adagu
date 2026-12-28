"use client";
import type { ReactNode } from "react";
import type { SavedQuestion } from "../lib/app/demo_questions";
import type { LetterResult, Result, TicketResult } from "../lib/app/result";
import { CONVENTION, fill, KIND, LATER, T, UNIT } from "../lib/app/strings";
import { formatDate } from "../lib/rules/dates";
import { auctionLaw, notesSpeech, waitingLines } from "../lib/rules/explanation";
import { formatRupees, type Rate } from "../lib/rules/interest";
import { LEGAL_NOTICE } from "../lib/rules/laws";
import { COMPANY_LOAN } from "../lib/rules/lender";
import type { NextStep } from "../lib/rules/next_step";
import { UNCLEAR } from "../lib/rules/templates_ta";
import { AnswerLangPicker, AnswerLangProvider } from "./answer_lang";
import { AskCard } from "./ask_card";
import { CompareCard } from "./compare_card";
import { ExplainCard } from "./explain_card";
import { useLang } from "./lang";
import { Law } from "./law";
import { PlayButton } from "./play_button";
import { useSite, useWords } from "./site";
import { TermsCard } from "./terms_card";

/** Every figure on this screen goes through here, so none can appear without its as-of date. */
function Figure({ label, value, asOf, children, className = "", id }: {
  label: string; value: string; asOf: string; children?: ReactNode; className?: string; id: string;
}) {
  const { t, lang } = useLang();
  return (
    <div className={`figure ${className}`} data-figure={id}>
      <h2>{label}</h2>
      <p className="amount">{value}</p>
      <p className="as-of">{fill(t(T.asOf), { date: formatDate(asOf, lang) })}</p>
      {children}
    </div>
  );
}

function Deadline({ result }: { result: TicketResult }) {
  const { window, windowLaw, facts, asOf } = result;
  const { t, lang } = useLang();
  const words = useWords();
  if (!window) return <p className="notice" data-company>{COMPANY_LOAN[lang]}</p>;
  const auction = auctionLaw(result);
  const advice = auction && waitingLines(result, lang).at(-1);
  const { daysLeft, status } = window;
  const count = daysLeft === 0 ? t(T.lastDay) : fill(t(daysLeft < 0 ? T.daysPast : T.daysLeft), { n: Math.abs(daysLeft) });
  return (
    <Figure id="deadline" label={t(T.deadline)} value={formatDate(window.deadline, lang)} asOf={asOf} className={`date ${status.toLowerCase()}`}>
      <p className="count">{words(count)}</p>
      {advice && <p className="advice">{advice}</p>}
      {windowLaw && <Law row={windowLaw} />}
      {auction && <Law row={auction} />}
      {facts.agreedMonths !== null && <p>{fill(t(T.byAgreement), { n: facts.agreedMonths })}</p>}
    </Figure>
  );
}

/** When the period printed on the letter ends. Left out when it is not known. */
function LoanEnds({ result: { maturity, facts: { period }, asOf } }: { result: LetterResult }) {
  const { t, lang } = useLang();
  if (!maturity || !period) return null;
  const { date, daysLeft } = maturity;
  return (
    <Figure id="maturity" label={t(T.maturity)} value={formatDate(date, lang)} asOf={asOf} className={`date ${daysLeft < 0 ? "past" : daysLeft <= 30 ? "close" : ""}`}>
      <p className="count">{daysLeft === 0 ? t(T.lastDay) : fill(t(daysLeft < 0 ? T.daysPast : T.daysLeft), { n: Math.abs(daysLeft) })}</p>
      <p>{fill(t(T.maturityFrom), { period: fill(t(period.unit === "month" ? T.months : T.days), { n: period.n }) })}</p>
    </Figure>
  );
}

/** What waiting costs: before and from the next dearer date, or the daily growth. */
function Waiting({ step, asOf }: { step: NextStep; asOf: string }) {
  const { t, lang } = useLang();
  if (step.kind === "daily") {
    return (
      <Figure id="per-30-days" label={t(T.addedPer30)} value={formatRupees(step.per30DaysPaise)} asOf={asOf}>
        <p>{fill(t(T.addedPerDay), { amount: formatRupees(step.perDayPaise) })}</p>
      </Figure>
    );
  }
  const date = (iso: string) => formatDate(iso, lang);
  return (
    <Figure id="saving" label={t(T.saveTitle)} value={formatRupees(step.savingPaise)} asOf={asOf} className="saving">
      <dl>
        <div><dt>{fill(t(T.payBy), { date: date(step.payBy) })}</dt><dd>{formatRupees(step.interestIfPaidByPaise)}</dd></div>
        <div><dt>{fill(t(T.payFrom), { date: date(step.starts) })}</dt><dd>{formatRupees(step.interestFromStartPaise)}</dd></div>
      </dl>
    </Figure>
  );
}

/** "20% per year", in the order each language says it. */
const rateText = ({ rate, unit }: Rate, lang: "ta" | "en") => (lang === "ta" ? `${UNIT[unit].ta} ${rate}%` : `${rate}% ${UNIT[unit].en.toLowerCase()}`);

function NextSlab({ result: { interest: { next, slabIndex, basis }, facts, asOf } }: { result: LetterResult }) {
  const { t, lang } = useLang();
  if (!next) return <><p className="note">{t(T.lastSlab)}</p>{!basis && <p className="note">{t(UNCLEAR)}</p>}</>;
  const newRate = facts.slabs[slabIndex + 1]!;
  return (
    <Figure id="next-slab" label={t(T.nextSlab)} value={formatDate(next.starts, lang)} asOf={asOf} className={`date ${next.daysUntil <= 30 ? "close" : ""}`}>
      <p className="count">{next.daysUntil === 1 ? t(T.startsTomorrow) : fill(t(T.startsIn), { n: next.daysUntil })}</p>
      {basis === "whole_period" && next.dearer && <p>{fill(t(LATER.whole), { DATE: formatDate(next.payBy, lang), RATE: rateText(newRate, lang) })}</p>}
      {basis === "new_days" && <p>{fill(t(LATER.newDays), { DATE: formatDate(next.starts, lang), RATE: rateText(newRate, lang) })}</p>}
      {!basis && <p>{t(UNCLEAR)}</p>}
    </Figure>
  );
}

interface Props { result: Result; speak?: boolean; saved?: readonly SavedQuestion[]; example?: Rate }
export const ResultView = (props: Props) =>
  <AnswerLangProvider><ResultBody {...props} /></AnswerLangProvider>;

function ResultBody({ result, speak = false, saved = [], example }: Props) {
  const { t, lang } = useLang();
  const { live, demo } = useSite();
  const { facts, asOf, interest, notes } = result;
  const unit = result.kind === "pawn_ticket" ? result.facts : result.facts.slabs[result.interest.slabIndex]!;
  const words = useWords();
  const notesText = notesSpeech(result);
  const warnings = notesText && words(notesText, "spoken");
  // "30 more days cost this much" is no help when the last date is nearer than that, or past.
  const waiting = result.step && !(result.step.kind === "daily" && result.kind === "pawn_ticket" && result.window && result.window.status !== "OPEN");
  return (
    <section className="result" aria-label={facts.name ?? t(T.noName)}>
      <div className="paper-name">
        <p>{t(KIND[result.kind])}{facts.number && <> · <span lang="en">{facts.number}</span></>}</p>
        <h1>{facts.name ?? t(T.noName)}</h1>
      </div>
      <AnswerLangPicker />
      <ExplainCard result={result} speak={speak} />
      <Figure id="total" label={t(T.total)} value={formatRupees(interest.totalPaise)} asOf={asOf} className="total">
        <p>{fill(t(T.principalPlus), { p: formatRupees(facts.principalPaise), i: formatRupees(interest.interestPaise) })}</p>
      </Figure>
      <Figure id="interest" label={t(T.interestToday)} value={formatRupees(interest.interestPaise)} asOf={asOf}>
        <p>
          {"parts" in interest && interest.parts.length > 1 && result.kind === "gold_loan_letter"
            ? interest.parts.map(({ slabIndex, days }) => fill(t(T.daysAt), { n: days, rate: rateText(result.facts.slabs[slabIndex]!, lang) })).join(" · ")
            : <>{unit.rate}% {t(UNIT[unit.unit]).toLowerCase()} · {fill(t(T.daysSoFar), { n: interest.daysElapsed })}</>}
          {"monthsCharged" in interest && interest.monthsCharged !== null && <> · {fill(t(T.monthsCharged), { n: interest.monthsCharged })}</>}
        </p>
        {result.kind === "gold_loan_letter" && !result.interest.basis && result.interest.slabIndex > 0 && <p>{t(T.allAtOneRate)}</p>}
        {result.kind === "pawn_ticket" && <p>{t(CONVENTION[result.facts.convention])}</p>}
      </Figure>
      {result.kind === "pawn_ticket" ? <Deadline result={result} /> : <><NextSlab result={result} /><LoanEnds result={result} /></>}
      {waiting && <Waiting step={result.step!} asOf={asOf} />}
      <CompareCard key={`compare ${asOf}`} result={result} example={example} />
      {(live || demo) && <AskCard key={asOf} result={result} saved={saved} />}
      <TermsCard result={result} />
      {notes.flags.length > 0 && (
        <section className="flags">
          <h2>{t(T.thingsToKnow)}</h2>
          {warnings && <PlayButton key={warnings} text={warnings} about={t(T.thingsToKnow)} />}
          {notes.flags.map((flag) => (
            <article key={flag.id} data-flag={flag.id}>
              <p className="flag-message">{words(flag.message[lang])}</p>
              {flag.laws.map((row) => <Law key={row.id} row={row} />)}
            </article>
          ))}
        </section>
      )}
      {/* Once, for every law row above, those in an answer included. Neither a letter nor a bank or finance company loan has any. */}
      {result.kind === "pawn_ticket" && result.window && <p className="legal">{LEGAL_NOTICE[lang]} {t(T.lawPlace)}</p>}
      {notes.termsNote && <p className="note">{notes.termsNote[lang]}</p>}
    </section>
  );
}
