"use client";
import type { ReactNode } from "react";
import type { LetterResult, Result, TicketResult } from "../lib/app/result";
import { CONVENTION, fill, KIND, T, UNIT } from "../lib/app/strings";
import { formatDate } from "../lib/rules/dates";
import { formatRupees } from "../lib/rules/interest";
import { LEGAL_NOTICE, type LawRow } from "../lib/rules/laws";
import { ExplainCard } from "./explain_card";
import { useLang } from "./lang";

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

function Law({ row }: { row: LawRow }) {
  const { lang, t } = useLang();
  return (
    <div className="law">
      <p>{lang === "ta" ? row.plain_ta : row.plain_en}</p>
      <p className="law-source">
        <a href={row.source_url} target="_blank" rel="noreferrer" aria-label={`${t(T.lawSource)}: ${row.act}, ${row.section}`}>
          <span lang="en">{row.act}, {row.section}</span>
        </a>
      </p>
    </div>
  );
}

function Deadline({ result: { window, windowLaw, facts, asOf } }: { result: TicketResult }) {
  const { t, lang } = useLang();
  const { daysLeft, status } = window;
  const count = daysLeft === 0 ? t(T.lastDay) : fill(t(daysLeft < 0 ? T.daysPast : T.daysLeft), { n: Math.abs(daysLeft) });
  return (
    <Figure id="deadline" label={t(T.deadline)} value={formatDate(window.deadline, lang)} asOf={asOf} className={`date ${status.toLowerCase()}`}>
      <p className="count">{count}</p>
      {windowLaw && <Law row={windowLaw} />}
      {facts.agreedMonths !== null && <p>{fill(t(T.byAgreement), { n: facts.agreedMonths })}</p>}
    </Figure>
  );
}

function NextSlab({ result: { interest: { next }, asOf } }: { result: LetterResult }) {
  const { t, lang } = useLang();
  if (!next) return <p className="note">{t(T.lastSlab)}</p>;
  const date = (iso: string) => formatDate(iso, lang);
  const saves = next.savingPaise > 0;
  return (
    <>
      <Figure id="next-slab" label={t(T.nextSlab)} value={date(next.starts)} asOf={asOf} className={`date ${next.daysUntil <= 30 ? "close" : ""}`}>
        <p className="count">{next.daysUntil === 1 ? t(T.startsTomorrow) : fill(t(T.startsIn), { n: next.daysUntil })}</p>
      </Figure>
      {saves && (
        <Figure id="saving" label={t(T.saveTitle)} value={formatRupees(next.savingPaise)} asOf={asOf} className="saving">
          <dl>
            <div><dt>{fill(t(T.payBy), { date: date(next.payBy) })}</dt><dd>{formatRupees(next.interestIfPaidByPaise)}</dd></div>
            <div><dt>{fill(t(T.payFrom), { date: date(next.starts) })}</dt><dd>{formatRupees(next.interestFromStartPaise)}</dd></div>
          </dl>
        </Figure>
      )}
    </>
  );
}

export function ResultView({ result }: { result: Result }) {
  const { t, lang } = useLang();
  const { facts, asOf, interest, notes } = result;
  const unit = result.kind === "pawn_ticket" ? result.facts : result.facts.slabs[result.interest.slabIndex]!;
  const showsLaw = notes.flags.length > 0 || (result.kind === "pawn_ticket" && result.windowLaw !== null);
  return (
    <section className="result" aria-label={facts.name ?? t(T.noName)}>
      <div className="paper-name">
        <p>{t(KIND[result.kind])}{facts.number && <> · <span lang="en">{facts.number}</span></>}</p>
        <h1>{facts.name ?? t(T.noName)}</h1>
      </div>
      <ExplainCard result={result} />
      <Figure id="total" label={t(T.total)} value={formatRupees(interest.totalPaise)} asOf={asOf} className="total">
        <p>{fill(t(T.principalPlus), { p: formatRupees(facts.principalPaise), i: formatRupees(interest.interestPaise) })}</p>
      </Figure>
      <Figure id="interest" label={t(T.interestToday)} value={formatRupees(interest.interestPaise)} asOf={asOf}>
        <p>
          {unit.rate}% {t(UNIT[unit.unit]).toLowerCase()} · {fill(t(T.daysSoFar), { n: interest.daysElapsed })}
          {"monthsCharged" in interest && interest.monthsCharged !== null && <> · {fill(t(T.monthsCharged), { n: interest.monthsCharged })}</>}
        </p>
        {result.kind === "pawn_ticket" && <p>{t(CONVENTION[result.facts.convention])}</p>}
      </Figure>
      {result.kind === "pawn_ticket" ? <Deadline result={result} /> : <NextSlab result={result} />}
      {notes.flags.length > 0 && (
        <section className="flags">
          <h2>{t(T.thingsToKnow)}</h2>
          {notes.flags.map((flag) => (
            <article key={flag.id} data-flag={flag.id}>
              <p className="flag-message">{flag.message[lang]}</p>
              {flag.laws.map((row) => <Law key={row.id} row={row} />)}
            </article>
          ))}
        </section>
      )}
      {showsLaw && <p className="legal">{LEGAL_NOTICE[lang]}</p>}
      {notes.termsNote && <p className="note">{notes.termsNote[lang]}</p>}
    </section>
  );
}
