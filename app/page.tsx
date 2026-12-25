"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "../components/lang";
import { useToday } from "../components/use_today";
import { confirmDraft } from "../lib/app/draft";
import { resultFor } from "../lib/app/result";
import { listTickets, type SavedTicket } from "../lib/app/store";
import { fill, KIND, RULE_PROBLEM, T } from "../lib/app/strings";
import { formatDate } from "../lib/rules/dates";
import { formatRupees } from "../lib/rules/interest";

function Card({ ticket, today }: { ticket: SavedTicket; today: string }) {
  const { t, lang } = useLang();
  const { draft } = ticket;
  const checked = ticket.confirmed ? confirmDraft(draft, today) : null;
  const worked = checked?.ok ? resultFor(checked.facts, today) : null;
  const name = (draft.fields.shop ?? draft.fields.lender)?.value || t(T.noName);
  let lines = <p className="todo">{t(worked && !worked.ok ? RULE_PROBLEM[worked.problem] : T.toConfirm)}</p>;
  if (worked?.ok) {
    const { result } = worked;
    const when = result.kind === "pawn_ticket"
      ? { label: T.deadline, date: result.window.deadline }
      : result.interest.next && { label: T.nextSlab, date: result.interest.next.starts };
    lines = (
      <>
        <p className="amount">{formatRupees(result.interest.totalPaise)}</p>
        <p>{t(T.total)} · {fill(t(T.asOf), { date: formatDate(today, lang) })}</p>
        {when && <p className="when">{t(when.label)}: <strong>{formatDate(when.date, lang)}</strong></p>}
      </>
    );
  }
  return (
    <li>
      <Link href={`/ticket/${ticket.id}`} className="card">
        <p>{t(KIND[draft.kind])}</p>
        <h2>{name}</h2>
        {lines}
      </Link>
    </li>
  );
}

export default function Home() {
  const { t } = useLang();
  const today = useToday();
  const [tickets, setTickets] = useState<SavedTicket[] | "failed" | null>(null);
  useEffect(() => { listTickets().then(setTickets, () => setTickets("failed")); }, []);
  return (
    <main>
      <p className="tagline">{t(T.tagline)}</p>
      <Link href="/scan" className="button main">{t(T.newTicket)}</Link>
      <h1 className="list-title">{t(T.myTickets)}</h1>
      {tickets === "failed" && <p role="alert" className="error">{t(T.storageFailed)}</p>}
      {Array.isArray(tickets) && tickets.length === 0 && <p>{t(T.noTickets)}</p>}
      {Array.isArray(tickets) && today && <ul className="cards">{tickets.map((x) => <Card key={x.id} ticket={x} today={today} />)}</ul>}
      <p className="hint">{t(T.onlyOnPhone)}</p>
    </main>
  );
}
