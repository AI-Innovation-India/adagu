"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AboutAndPrivacy, BuiltWith, HowItWorks, TrustStrip } from "./home_sections";
import { ExampleCard } from "./example_card";
import { useLang } from "./lang";
import { LiveOff, useSite } from "./site";
import { TalkButton } from "./talk_button";
import { TicketCard } from "./ticket_card";
import { useToday } from "./use_today";
import { FaultTrace } from "./trace";
import type { ExampleFigures } from "../lib/app/example";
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

export function Home({ example, talk }: { example: ExampleFigures; talk: boolean }) {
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
      {Array.isArray(tickets) && today && <ul className="cards">{homeCards(tickets, today).map((card) => <TicketCard key={card.ticket.id} card={card} />)}</ul>}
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
            {talk && <TalkButton />}
          </>
        )}
        <ExampleCard example={example} />
      </section>
      {(returning || tickets === "failed") && mine}
      <section className="news" aria-labelledby="news">
        <h2 id="news">{t(HOME.isNew)}</h2>
        <ul className="cards">
          {[...(talk && !demoOnly ? [HOME.newTalk] : []), ...HOME.news].map(({ title, text }) => (
            <li key={title.en} className="card"><h3><Both text={title} /></h3><p><Both text={text} /></p></li>
          ))}
        </ul>
      </section>
      <HowItWorks />
      <TrustStrip />
      <BuiltWith />
      <AboutAndPrivacy talk={talk && !demoOnly} />
    </main>
  );
}
