"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLang } from "../../components/lang";
import { LiveOff, useSite } from "../../components/site";
import { Reading, useReader } from "../../components/reading";
import { ReadError, readPhotos, shrink } from "../../lib/app/photo";
import { saveTicket } from "../../lib/app/store";
import { KIND, KIND_HINT, READ_PROBLEM, T } from "../../lib/app/strings";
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
    </section>
  );
}

export default function Scan() {
  const { t } = useLang();
  const router = useRouter();
  const reader = useReader();
  const { demoOnly } = useSite();
  const [kind, setKind] = useState<DocumentKind | null>(null);
  const [front, setFront] = useState<Blob | null>(null);
  const [back, setBack] = useState<Blob | null>(null);

  const read = () => {
    if (!kind || !front) return;
    const photos = kind === "pawn_ticket" && back ? [front, back] : [front];
    void reader.start(async (signal) => {
      const draft = await readPhotos(kind, photos, signal);
      // Not randomUUID: browsers only offer that on https and localhost.
      const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      await saveTicket({ id, createdAt: Date.now(), draft, confirmed: false, photos });
      router.replace(`/ticket/${id}`);
    });
  };

  if (demoOnly) return <main><h1>{t(T.newTicket)}</h1><LiveOff /></main>;
  if (reader.busy) return <main><Reading reader={reader} /></main>;
  return (
    <main>
      <h1>{t(T.newTicket)}</h1>
      <fieldset className="kinds big">
        <legend>{t(T.whichPaper)}</legend>
        {(Object.keys(KIND) as DocumentKind[]).map((k) => (
          <label key={k} className="choice">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            <span><strong>{t(KIND[k])}</strong> {t(KIND_HINT[k])}</span>
          </label>
        ))}
      </fieldset>
      {kind && (
        <>
          <PhotoPicker id="front" label={t(kind === "pawn_ticket" ? T.front : T.letterPage)} photo={front}
            onPhoto={(p) => { setFront(p); reader.clear(); }} />
          {kind === "pawn_ticket" && <PhotoPicker id="back" label={t(T.back)} hint={t(T.backHint)} photo={back}
            onPhoto={(p) => { setBack(p); reader.clear(); }} />}
          {reader.problem && <p role="alert" className="error">{reader.problem}</p>}
          <p className="hint">{t(T.photoIsSent)}</p>
          <button type="button" className="main" disabled={!front} onClick={read}>{t(reader.problem ? T.retry : T.read)}</button>
        </>
      )}
    </main>
  );
}
