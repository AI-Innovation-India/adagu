"use client";
import Link from "next/link";
import type { HomeCard } from "../lib/app/home";
import { fill, KIND, RULE_PROBLEM, T } from "../lib/app/strings";
import { formatDate } from "../lib/rules/dates";
import { auctionLaw, cardSpeech, isCompany, waitingLines } from "../lib/rules/explanation";
import { formatRupees } from "../lib/rules/interest";
import { LEGAL_NOTICE } from "../lib/rules/laws";
import { COMPANY_LOAN } from "../lib/rules/lender";
import { useLang } from "./lang";
import { Law } from "./law";
import { useSite, useWords } from "./site";
import { PlayButton } from "./play_button";

export function TicketCard({ card: { ticket, result, problem, urgent } }: { card: HomeCard }) {
  const { t, lang } = useLang();
  const { demo } = useSite();
  const words = useWords();
  const { draft, owner } = ticket;
  const name = (draft.fields.shop ?? draft.fields.lender)?.value || t(T.noName);
  const speech = result && words(cardSpeech(result) ?? "", "spoken");
  const lines = result ? waitingLines(result, lang) : [];
  const auction = result && auctionLaw(result);
  const window = result?.kind === "pawn_ticket" ? result.window : null;
  const rights = result?.notes.flags.find((f) => f.id === "past_window")?.laws ?? (auction ? [auction] : []);
  return (
    <li className={`card ${urgent ? "urgent" : ""}`} data-ticket={ticket.id}>
      <Link href={demo ? `/demo/${ticket.id}` : `/ticket/${ticket.id}${ticket.confirmed ? "" : "?screen=check"}`}>
        <p>{owner && <strong className="owner">{owner}</strong>}{t(KIND[draft.kind])}</p>
        <h2>{name}</h2>
        {!result && <p className="todo">{t(problem ? RULE_PROBLEM[problem] : T.toConfirm)}</p>}
        {window && (
          <p className="when">
            {t(T.deadline)}: <strong>{formatDate(window.deadline, lang)}</strong>
            {urgent && <strong className="left">{window.daysLeft === 0 ? t(T.lastDay) : fill(t(window.daysLeft < 0 ? T.daysPast : T.daysLeft), { n: Math.abs(window.daysLeft) })}</strong>}
          </p>
        )}
        {result && isCompany(result) && <p>{COMPANY_LOAN[lang]}</p>}
        {lines.map((line) => <p key={line} className="step">{words(line)}</p>)}
        {result?.step?.kind === "daily" && lines.length > 0 && !auction && <p className="hint">{t(T.per30)}</p>}
        {result && <p>{t(T.total)}: <strong>{formatRupees(result.interest.totalPaise)}</strong><br /><span className="hint">{fill(t(T.asOf), { date: formatDate(result.asOf, lang) })}</span></p>}
      </Link>
      {speech && <PlayButton key={speech} text={speech} about={owner ? `${owner}, ${name}` : name} />}
      {rights.length > 0 && (
        <div className="rights">
          {rights.map((row) => <Law key={row.id} row={row} />)}
          <p className="legal">{LEGAL_NOTICE[lang]}</p>
        </div>
      )}
    </li>
  );
}
