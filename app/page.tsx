"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AboutAndPrivacy, BuiltWith, HowItWorks, TrustStrip } from "../components/home_sections";
import { useLang } from "../components/lang";
import { LiveOff, useSite } from "../components/site";
import { TicketCard } from "../components/ticket_card";
import { useToday } from "../components/use_today";
import { FaultTrace } from "../components/trace";
import { homeCards } from "../lib/app/home";
import { forgetScan } from "../lib/app/scan_memory";
import { listTickets, type SavedTicket } from "../lib/app/store";
import { HOME, T } from "../lib/app/strings";

/** The chosen language, with the other one smaller below it. */
function Both({ text }: { text: { ta: string; en: string } }) {
  const { lang } = useLang();
  const other = lang === "ta" ? "en" : "ta";
  return <><span lang={lang}>{text[lang]}</span> <span lang={other} className="other">{text[other]}</span></>;
}

export default function Home() {
  const { t } = useLang();
  const today = useToday();
  const { demoOnly } = useSite();
  const [tickets, setTickets] = useState<SavedTicket[] | "failed" | null>(null);
  useEffect(() => { forgetScan(); listTickets().then(setTickets, () => setTickets("failed")); }, []);
  // Saved tickets come straight after the buttons, for people who are back to look at one.
  const returning = Array.isArray(tickets) && tickets.length > 0;
  const mine = (
    <section className="mine">
      <h2 className="list-title">{t(T.myTickets)}</h2>
      {tickets === "failed" && <p role="alert" className="error">{t(T.storageFailed)}</p>}
      {tickets === "failed" && <FaultTrace step="store" error="storage_failed" />}
      {Array.isArray(tickets) && tickets.length === 0 && <p>{t(T.noTickets)}</p>}
      {Array.isArray(tickets) && today && <ul className="cards">{homeCards(tickets, today).map((card) => <TicketCard key={card.ticket.id} card={card} />)}</ul>}
      <p className="hint">{t(T.onlyOnPhone)}</p>
    </section>
  );
  return (
    <main className="home">
      <section className="hero">
        <h1><Both text={HOME.pitch} /></h1>
        {demoOnly ? <LiveOff /> : (
          <>
            <Link href="/scan" className="button main two"><Both text={HOME.scan} /></Link>
            <Link href="/demo" className="button main second two"><Both text={HOME.sample} /></Link>
          </>
        )}
      </section>
      {returning && mine}
      <HowItWorks />
      {!returning && mine}
      <TrustStrip />
      <BuiltWith />
      <AboutAndPrivacy />
    </main>
  );
}
