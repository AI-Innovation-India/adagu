"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DEMO_DATE } from "../lib/app/demo_date";
import { confirmDraft, type Draft } from "../lib/app/draft";
import { homeCards } from "../lib/app/home";
import { resultFor } from "../lib/app/result";
import type { SavedTicket } from "../lib/app/store";
import { KIND, RULE_PROBLEM, T } from "../lib/app/strings";
import type { DocumentKind } from "../lib/documents/schemas";
import { ConfirmForm } from "./confirm_form";
import { useLang } from "./lang";
import { NavBar, openScreen, useScreen } from "./nav";
import { ResultView } from "./result_view";
import { TicketCard } from "./ticket_card";

export function DemoList({ documents }: { documents: { id: string; kind: DocumentKind; name: string; photo: string }[] }) {
  const { t } = useLang();
  return (
    <main>
      <h1>{t(T.chooseSample)}</h1>
      <Link href="/demo/all" className="button main">{t(T.seeAllSamples)}</Link>
      <ul className="samples">
        {documents.map(({ id, kind, name, photo }) => (
          <li key={id}>
            <Link href={`/demo/${id}`}>
              <img src={photo} alt="" width={96} height={96} loading="lazy" />
              <span><strong>{name}</strong>{t(KIND[kind])}</span>
            </Link>
          </li>
        ))}
      </ul>
      <NavBar />
    </main>
  );
}

/** The same confirm and result screens as a real ticket, starting from a saved reading. Nothing is stored. */
export function DemoTicket({ draft: initial, photos: urls }: { draft: Draft; photos: string[] }) {
  const { t } = useLang();
  const [draft, setDraft] = useState(initial);
  const [owner, setOwner] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [photos, setPhotos] = useState<Blob[]>([]);
  useEffect(() => {
    let here = true;
    Promise.all(urls.map(async (url) => (await fetch(url)).blob())).then((all) => { if (here) setPhotos(all); }, () => { /* the reading can still be checked */ });
    return () => { here = false; };
  }, []);

  // Opened straight at the result, nothing is confirmed yet, so the confirm screen comes first.
  const checked = useScreen() === "result" && confirmed ? confirmDraft(draft, DEMO_DATE) : null;
  if (!checked?.ok) {
    return (
      <main>
        <ConfirmForm initial={draft} initialOwner={owner} photos={photos} asOf={DEMO_DATE}
          onConfirm={(next, name) => { setDraft(next); setOwner(name); setConfirmed(true); openScreen("result"); }} />
        <NavBar parent="/demo" />
      </main>
    );
  }
  const worked = resultFor(checked.facts, DEMO_DATE);
  return (
    <main>
      {worked.ok ? <ResultView result={worked.result} speak /> : <p role="alert" className="error">{t(RULE_PROBLEM[worked.problem])}</p>}
      <div className="buttons after">
        <button type="button" onClick={() => window.history.back()}>{t(T.edit)}</button>
        <Link href="/demo" className="button">{t(T.otherSample)}</Link>
      </div>
      <NavBar parent="/demo" />
    </main>
  );
}

export function DemoFamily({ tickets }: { tickets: SavedTicket[] }) {
  const { t } = useLang();
  return (
    <main>
      <h1>{t(T.allSamples)}</h1>
      <ul className="cards">{homeCards(tickets, DEMO_DATE).map((card) => <TicketCard key={card.ticket.id} card={card} />)}</ul>
      <Link href="/demo" className="button">{t(T.otherSample)}</Link>
      <NavBar parent="/demo" />
    </main>
  );
}
