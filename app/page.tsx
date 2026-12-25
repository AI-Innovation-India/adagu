"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "../components/lang";
import { LiveOff, useSite } from "../components/site";
import { TicketCard } from "../components/ticket_card";
import { useToday } from "../components/use_today";
import { homeCards } from "../lib/app/home";
import { forgetScan } from "../lib/app/scan_memory";
import { listTickets, type SavedTicket } from "../lib/app/store";
import { T } from "../lib/app/strings";

export default function Home() {
  const { t } = useLang();
  const today = useToday();
  const { demoOnly } = useSite();
  const [tickets, setTickets] = useState<SavedTicket[] | "failed" | null>(null);
  useEffect(() => { forgetScan(); listTickets().then(setTickets, () => setTickets("failed")); }, []);
  return (
    <main>
      <p className="tagline">{t(T.tagline)}</p>
      {demoOnly ? <LiveOff /> : (
        <>
          <Link href="/scan" className="button main">{t(T.newTicket)}</Link>
          <Link href="/demo" className="button wide">{t(T.trySample)}</Link>
        </>
      )}
      <h1 className="list-title">{t(T.myTickets)}</h1>
      {tickets === "failed" && <p role="alert" className="error">{t(T.storageFailed)}</p>}
      {Array.isArray(tickets) && tickets.length === 0 && <p>{t(T.noTickets)}</p>}
      {Array.isArray(tickets) && today && <ul className="cards">{homeCards(tickets, today).map((card) => <TicketCard key={card.ticket.id} card={card} />)}</ul>}
      <p className="hint">{t(T.onlyOnPhone)}</p>
    </main>
  );
}
