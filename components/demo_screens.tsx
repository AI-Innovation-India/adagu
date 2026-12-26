"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DEMO_DATE } from "../lib/app/demo_date";
import type { SavedQuestion } from "../lib/app/demo_questions";
import type { Rate } from "../lib/rules/interest";
import type { Draft } from "../lib/app/draft";
import { homeCards } from "../lib/app/home";
import type { SavedTicket } from "../lib/app/store";
import { KIND, T } from "../lib/app/strings";
import type { DocumentKind } from "../lib/documents/schemas";
import { ConfirmForm } from "./confirm_form";
import { useLang } from "./lang";
import { NavBar, openScreen, useScreen } from "./nav";
import { SafeResult } from "./safe_result";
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

/**
 * The same result and confirm screens as a real ticket, from a saved reading. The result comes first,
 * and a reload stays on it; the check form is one tap away. Nothing is stored.
 */
export function DemoTicket({ draft: initial, photos: urls, saved, example }: { draft: Draft; photos: string[]; saved: readonly SavedQuestion[]; example?: Rate }) {
  const { t } = useLang();
  const [draft, setDraft] = useState(initial);
  const [owner, setOwner] = useState("");
  /** Only right after Confirm, so opening a sample stays quiet. */
  const [justConfirmed, setJustConfirmed] = useState(false);
  /** The result is the screen before this one, so Confirm goes back to it. */
  const fromResult = useRef(false);
  const [photos, setPhotos] = useState<Blob[]>([]);
  const checking = useScreen() === "check";
  useEffect(() => {
    if (!checking) return void (fromResult.current = false);
    setJustConfirmed(false);
    if (photos.length > 0) return;
    let here = true;
    Promise.all(urls.map(async (url) => (await fetch(url)).blob())).then((all) => { if (here) setPhotos(all); }, () => { /* the reading can still be checked */ });
    return () => { here = false; };
  }, [checking]);

  if (checking) {
    const confirm = (next: Draft, name: string) => {
      setDraft(next);
      setOwner(name);
      setJustConfirmed(true);
      if (fromResult.current) window.history.back();
      else openScreen(null);
      window.scrollTo(0, 0);
    };
    return (
      <main>
        <ConfirmForm initial={draft} initialOwner={owner} photos={photos} asOf={DEMO_DATE} onConfirm={confirm} />
        <NavBar parent="/demo" />
      </main>
    );
  }
  return (
    <main>
      <a href="?screen=check" className="see-read" onClick={(event) => { event.preventDefault(); fromResult.current = true; openScreen("check"); }}>{t(T.seeRead)}</a>
      <SafeResult draft={draft} asOf={DEMO_DATE} speak={justConfirmed} saved={saved} example={example} />
      <div className="buttons after">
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
