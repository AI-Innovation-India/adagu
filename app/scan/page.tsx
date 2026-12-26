"use client";
import { useEffect, useState } from "react";
import { useLang } from "../../components/lang";
import { FaultTrace } from "../../components/trace";
import { NavBar, openTicket, useTicketId } from "../../components/nav";
import { LiveOff, useSite } from "../../components/site";
import { Reading, useReader } from "../../components/reading";
import { randomId, ReadError, readPhotos, samePhotos, shrink } from "../../lib/app/photo";
import { TicketScreen } from "../../components/ticket_screen";
import { keepScan, lastScan } from "../../lib/app/scan_memory";
import { getTicket, saveTicket } from "../../lib/app/store";
import { KIND, KIND_HINT, READ_BUTTON, READ_PROBLEM, T } from "../../lib/app/strings";
import type { DocumentKind } from "../../lib/documents/schemas";
import type { Text } from "../../lib/rules/flags";

function PhotoPicker({ id, label, hint, photo, onPhoto }: {
  id: string; label: string; hint?: string; photo: Blob | null; onPhoto: (photo: Blob | null) => void;
}) {
  const { t } = useLang();
  const [url, setUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<Text | null>(null);
  useEffect(() => {
    if (!photo) return setUrl(null);
    const made = URL.createObjectURL(photo);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ""; // so the same file can be picked again
    if (!file) return;
    setProblem(null);
    try {
      onPhoto(await shrink(file));
    } catch (error) {
      setProblem(READ_PROBLEM[error instanceof ReadError ? error.problem : "photo_unreadable"]);
    }
  };
  return (
    <section className="picker" aria-labelledby={`${id}-label`}>
      <h2 id={`${id}-label`}>{label}</h2>
      {hint && <p>{hint}</p>}
      {url && <img src={url} alt={label} />}
      <div className="buttons">
        <label className="button">
          <input type="file" id={`${id}-camera`} accept="image/*" capture="environment" onChange={(e) => pick(e.currentTarget)} />
          {t(T.camera)}
        </label>
        <label className="button">
          <input type="file" id={`${id}-file`} accept="image/*" onChange={(e) => pick(e.currentTarget)} />
          {t(T.gallery)}
        </label>
        {photo && <button type="button" className="quiet" onClick={() => onPhoto(null)}>{t(T.remove)}</button>}
      </div>
      {problem && <p role="alert" className="error">{t(problem)}</p>}
      {problem && <FaultTrace step="photo" error="photo_unreadable" />}
    </section>
  );
}

/**
 * After a reading, this page shows the ticket itself and only the address changes. Opening the
 * ticket's own page would ask the server for it, over a connection that may have died meanwhile.
 */
export default function Scan() {
  const ticket = useTicketId();
  return ticket ? <TicketScreen key={ticket} id={ticket} /> : <ScanForm />;
}

function ScanForm() {
  const { t } = useLang();
  const reader = useReader();
  const { demoOnly } = useSite();
  const [kind, setKind] = useState<DocumentKind | null>(null);
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);
  useEffect(() => { // after coming back to this screen
    const last = lastScan();
    setKind(last.kind); setFront(last.front); setBack(last.back);
  }, []);

  const read = async () => {
    if (!kind || !front) return;
    const photos = kind === "pawn_ticket" && back ? [front, back] : [front];
    // Back from the confirm screen with nothing changed: open that ticket, not a second one.
    const { read: before } = lastScan();
    if (before?.kind === kind && samePhotos(before.photos, photos) && await getTicket(before.id).catch(() => undefined)) {
      return openTicket(before.id, "push");
    }
    void reader.start(async (signal, onProgress) => {
      const draft = await readPhotos(kind, photos, signal, onProgress);
      const id = randomId();
      await saveTicket({ id, createdAt: Date.now(), draft, confirmed: false, photos });
      if (signal.aborted) return; // the person went back while it was being saved; it is on the home screen
      keepScan({ read: { id, kind, photos } });
      openTicket(id, "replace"); // in place of the reading screen
    });
  };

  if (demoOnly) return <main><h1>{t(T.newTicket)}</h1><LiveOff /><NavBar /></main>;
  if (reader.shown) return <main><Reading reader={reader} /><NavBar /></main>;
  return (
    <main>
      <h1>{t(T.newTicket)}</h1>
      <fieldset className="kinds big">
        <legend>{t(T.whichPaper)}</legend>
        {(Object.keys(KIND) as DocumentKind[]).map((k) => (
          <label key={k} className="choice">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); keepScan({ kind: k }); }} />
            <span><strong>{t(KIND[k])}</strong> {t(KIND_HINT[k])}</span>
          </label>
        ))}
      </fieldset>
      {kind && (
        <>
          <section className="notice before-photo">
            <h2>{t(T.beforePhoto)}</h2>
            <ul>{[T.readsOnly, T.photoKept, T.nothingKept, T.coverName, T.voiceSent].map((line) => <li key={line.en}>{t(line)}</li>)}</ul>
          </section>
          <PhotoPicker id="front" label={t(kind === "pawn_ticket" ? T.front : T.letterPage)} photo={front}
            onPhoto={(p) => { setFront(p); keepScan({ front: p }); }} />
          {kind === "pawn_ticket" && <PhotoPicker id="back" label={t(T.back)} hint={t(T.backHint)} photo={back}
            onPhoto={(p) => { setBack(p); keepScan({ back: p }); }} />}
          <button type="button" className="main" disabled={!front} onClick={read}>{t(READ_BUTTON[kind])}</button>
        </>
      )}
      <NavBar />
    </main>
  );
}
