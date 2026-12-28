"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  changeKind, confirmDraft, emptyRow, FIELDS, neededUnread, parseField, type Answers, type Draft, type DraftField, type FieldSpec, type Issue,
} from "../lib/app/draft";
import { readPhotos } from "../lib/app/photo";
import { CONVENTION, FIELD, fill, ISSUE, KIND, LOOKS_LIKE, T, UNIT } from "../lib/app/strings";
import { otherKind, settle } from "../lib/app/wrong_type";
import type { DocumentKind } from "../lib/documents/schemas";
import { formatDate } from "../lib/rules/dates";
import { formatRupees } from "../lib/rules/interest";
import type { Period } from "../lib/rules/normalise";
import { CONVENTIONS } from "../lib/rules/pawn";
import { useLang } from "./lang";
import { useSite } from "./site";
import { Reading, useReader } from "./reading";

/** How our code understood the text, so 02/01/2026 is seen as 2 January before anything is worked out. */
function useMeaning() {
  const { lang, t } = useLang();
  return (type: FieldSpec["type"], text: string): string | null => {
    if (!text.trim()) return null;
    const value = parseField(type, text);
    if (value === undefined) return null;
    if (type === "date") return formatDate(value as string, lang);
    if (type === "money") return formatRupees(value as number);
    if (type === "rate") return `${value}%`;
    if (type === "period") { const { n, unit } = value as Period; return fill(t(unit === "month" ? T.months : T.days), { n }); }
    if (type === "limit") return value === null ? t(T.after) : fill(t(T.within), { n: value as number });
    return null;
  };
}

function FieldInput({ id, spec, field, issue, onChange }: {
  id: string; spec: FieldSpec; field: DraftField; issue: Issue | undefined; onChange: (field: DraftField) => void;
}) {
  const { t } = useLang();
  const meaning = useMeaning()(spec.type, field.value);
  const empty = !field.value.trim() && !field.absent && !spec.optional;
  const set = (value: string) => onChange({ source: field.source, value });
  // Amber as soon as it is known to be missing; other issues appear after Confirm is pressed.
  const amber = empty || issue !== undefined;
  const common = { id, "aria-invalid": amber, "aria-describedby": `${id}-help` };
  const label = t(FIELD[spec.name]!);
  return (
    <div className={`field ${amber ? "amber" : ""}`} data-field={id}>
      {spec.type === "convention" ? (
        <fieldset id={id} tabIndex={-1} aria-describedby={`${id}-help`}>
          <legend>{label}</legend>
          {CONVENTIONS.map((c) => (
            <label key={c} className="choice">
              <input type="radio" name={id} value={c} checked={field.value === c} onChange={() => set(c)} />
              <span>{t(CONVENTION[c])}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <>
          <label htmlFor={id}>{label}</label>
          {spec.type === "unit" ? (
            <select {...common} value={field.value} onChange={(e) => set(e.target.value)}>
              <option value="">{t(T.choose)}</option>
              {(["per_month", "per_annum"] as const).map((u) => <option key={u} value={u}>{t(UNIT[u])}</option>)}
            </select>
          ) : (
            <input {...common} type="text" autoComplete="off" value={field.value} disabled={field.absent}
              placeholder={spec.type === "date" ? "dd/mm/yyyy" : undefined}
              inputMode={spec.type === "rate" ? "decimal" : undefined} onChange={(e) => set(e.target.value)} />
          )}
        </>
      )}
      <div id={`${id}-help`}>
        {meaning && <p className="meaning">= {meaning}</p>}
        {empty && <p className="problem">{field.source ? t(T.notMatched) : t(T.notFound)}</p>}
        {!empty && issue && <p className="problem">{t(ISSUE[issue])}</p>}
        {field.source
          ? <p className="source"><span>{t(T.printed)}:</span> <q>{field.source}</q></p>
          : !empty && !field.absent && !(spec.optional && !field.value) && <p className="source">{t(T.noSource)}</p>}
      </div>
      {spec.canBeAbsent && (empty || field.absent) && (
        <label className="choice small">
          <input type="checkbox" checked={field.absent ?? false}
            onChange={(e) => onChange({ value: "", source: field.source, ...(e.target.checked && { absent: true }) })} />
          <span>{t(T.notPrinted)}</span>
        </label>
      )}
    </div>
  );
}

function AnswerInput({ name, label, hint, value, issue, type, onChange }: {
  name: keyof Answers; label: string; hint?: string; value: string; issue: Issue | undefined; type: "money" | "months"; onChange: (value: string) => void;
}) {
  const { t } = useLang();
  const meaning = useMeaning()(type === "money" ? "money" : "text", value);
  const id = `answers.${name}`;
  return (
    <div className={`field ${issue ? "amber" : ""}`} data-field={id}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" inputMode={type === "money" ? "decimal" : "numeric"} autoComplete="off" value={value}
        aria-invalid={issue !== undefined} aria-describedby={`${id}-help`} onChange={(e) => onChange(e.target.value)} />
      <div id={`${id}-help`}>
        {hint && <p className="hint">{hint}</p>}
        {meaning && <p className="meaning">= {meaning}</p>}
        {issue && <p className="problem">{t(ISSUE[issue])}</p>}
      </div>
    </div>
  );
}

export function ConfirmForm({ initial, initialOwner, photos, covered = false, asOf, onConfirm }: {
  initial: Draft; initialOwner: string; photos: Blob[]; covered?: boolean; asOf: string; onConfirm: (draft: Draft, owner: string) => void;
}) {
  const { t } = useLang();
  const [draft, setDraft] = useState(initial);
  const [owner, setOwner] = useState(initialOwner);
  const [tried, setTried] = useState(false);
  /** The type the photo was last read as. */
  const [readAs, setReadAs] = useState(initial.kind);
  /** Something needed was not read, and may be under a box. Not worked out again while typing. */
  const [underBox, setUnderBox] = useState(covered && neededUnread(initial));
  /** What was entered under the other type, in case the person switches back. */
  const other = useRef<Partial<Record<DocumentKind, Draft>>>({});
  /** False in the page as first sent, where a press would only reload it (demo screens on a slow phone). */
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const reader = useReader();
  const { live } = useSite();

  const spec = FIELDS[draft.kind];
  const checked = confirmDraft(draft, asOf);
  const issues = checked.ok ? {} : checked.issues;
  const shown = (key: string) => (tried ? issues[key] : undefined);
  const setAnswer = (name: keyof Answers) => (value: string) =>
    setDraft((d) => ({ ...d, answers: { ...d.answers, [name]: value } as Answers }));

  const switchTo = (kind: DocumentKind) => {
    if (kind === draft.kind) return;
    other.current[draft.kind] = draft;
    setDraft(other.current[kind] ?? changeKind(draft, kind));
    setReadBoth(false);
    setTried(false);
  };
  /** Neither reading fitted its type, so the person is asked to look closely. */
  const [readBoth, setReadBoth] = useState(false);
  const readAgain = (kind: DocumentKind) => reader.start(async (signal, onProgress) => {
    // A letter is read from one page.
    const pages = kind === "pawn_ticket" ? photos : photos.slice(0, 1);
    const next = await readPhotos(kind, pages, signal, onProgress);
    const before = draft.kind === kind ? other.current[otherKind(kind)] : draft;
    const { use, both } = before?.mismatch ? settle(before, next) : { use: next, both: false };
    if (before) other.current[before.kind] = before;
    other.current[kind] = next;
    setDraft(use);
    setReadAs(use.kind);
    setUnderBox(covered && neededUnread(use));
    setReadBoth(both);
    setTried(false);
    window.history.back(); // from the reading screen to this one
  });
  const submit = () => {
    if (checked.ok) return onConfirm(draft, owner.trim());
    setTried(true);
    const key = Object.keys(issues)[0]!;
    requestAnimationFrame(() => {
      const target = document.getElementById(key);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
    });
  };

  if (reader.shown) return <Reading reader={reader} covered={covered} />;
  return (
    <form className="confirm" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h1>{t(T.checkTitle)}</h1>
      <p>{t(T.checkIntro)}</p>
      <Photos photos={photos} />

      <fieldset className="kinds">
        <legend>{t(T.paperType)}</legend>
        {(Object.keys(FIELDS) as DocumentKind[]).map((kind) => (
          <label key={kind} className="choice">
            <input type="radio" name="kind" value={kind} checked={draft.kind === kind} onChange={() => switchTo(kind)} />
            <span>{t(KIND[kind])}</span>
          </label>
        ))}
      </fieldset>
      {draft.kind !== readAs && (
        <div className="notice">
          <p>{t(T.typeChanged)}</p>
          {live && photos.length > 0 && <button type="button" onClick={() => readAgain(draft.kind)}>{t(T.readAgain)}</button>}
        </div>
      )}

      {readBoth && <p className="notice" role="status">{t(T.readBoth)}</p>}
      {underBox && draft.mismatch !== "sure" && (
        <div className="notice" role="status">
          <p>{t(T.coverCheck)}</p>
          {live && <Link href="/scan" className="button">{t(T.changePhoto)}</Link>}
        </div>
      )}
      {draft.mismatch ? (
        <section className="notice wrong-type" role="alert">
          <p>{t(LOOKS_LIKE[otherKind(draft.kind)].ask)}</p>
          {live && photos.length > 0 && (
            <button type="button" className="main" onClick={() => readAgain(otherKind(draft.kind))}>{t(LOOKS_LIKE[otherKind(draft.kind)].button)}</button>
          )}
        </section>
      ) : <>
      {spec.fields.map((s) => (
        <FieldInput key={`${draft.kind}.${s.name}`} id={s.name} spec={s} field={draft.fields[s.name] ?? { value: "", source: null }} issue={shown(s.name)}
          onChange={(field) => setDraft((d) => ({ ...d, fields: { ...d.fields, [s.name]: field } }))} />
      ))}

      <section id="rows" tabIndex={-1} className="rows">
        <h2>{t(spec.rows === "items" ? T.items : T.slabs)}</h2>
        {spec.rows === "items" ? draft.rows.length === 0 && <p className="hint">{t(T.noItems)}</p> : (draft.rows.length === 0 || shown("rows")) && (
          <p className="problem boxed">{t(ISSUE[draft.rows.length === 0 ? "no_rows" : shown("rows")!])}</p>
        )}
        {draft.rows.map((row, i) => (
          <fieldset key={i} className="row">
            <legend>{t(T.row)} {i + 1}</legend>
            {spec.columns.map((s) => (
              <FieldInput key={s.name} id={`rows.${i}.${s.name}`} spec={s} field={row[s.name]!} issue={shown(`rows.${i}.${s.name}`)}
                onChange={(field) => setDraft((d) => ({ ...d, rows: d.rows.map((r, j) => (j === i ? { ...r, [s.name]: field } : r)) }))} />
            ))}
            <button type="button" className="quiet" aria-label={`${t(T.row)} ${i + 1}: ${t(T.remove)}`}
              onClick={() => setDraft((d) => ({ ...d, rows: d.rows.filter((_, j) => j !== i) }))}>{t(T.remove)}</button>
          </fieldset>
        ))}
        <button type="button" onClick={() => setDraft((d) => ({ ...d, rows: [...d.rows, emptyRow(d.kind)] }))}>{t(T.addRow)}</button>
      </section>

      {draft.kind === "pawn_ticket" && (
        <section className="optional">
          <h2>{t(T.optional)}</h2>
          <p>{t(T.optionalHint)}</p>
          <AnswerInput name="agreedMonths" type="months" label={t(T.agreed)} hint={t(T.agreedHint)} value={draft.answers.agreedMonths}
            issue={shown("answers.agreedMonths")} onChange={setAnswer("agreedMonths")} />
          <AnswerInput name="received" type="money" label={t(T.received)} value={draft.answers.received}
            issue={shown("answers.received")} onChange={setAnswer("received")} />
          <AnswerInput name="extraCharges" type="money" label={t(T.extra)} value={draft.answers.extraCharges}
            issue={shown("answers.extraCharges")} onChange={setAnswer("extraCharges")} />
          {(["hasTamil", "hasEnglish"] as const).map((name) => (
            <fieldset key={name} className="inline">
              <legend>{t(T[name])}</legend>
              {([["yes", T.yes], ["no", T.no], ["", T.unsure]] as const).map(([value, text]) => (
                <label key={value} className="choice">
                  <input type="radio" name={name} checked={draft.answers[name] === value} onChange={() => setAnswer(name)(value)} />
                  <span>{t(text)}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </section>
      )}

      <div className="field">
        <label htmlFor="owner">{t(T.owner)}</label>
        <input id="owner" type="text" autoComplete="off" maxLength={30} value={owner} aria-describedby="owner-help" onChange={(e) => setOwner(e.target.value)} />
        <p id="owner-help" className="hint">{t(T.ownerHint)}</p>
      </div>

      <div className="submit">
        <p role="status">{tried && !checked.ok && fill(t(T.fixFirst), { n: Object.keys(issues).length })}</p>
        <button type="submit" className="main" disabled={!ready}>{t(T.confirm)}</button>
      </div>
      </>}
    </form>
  );
}

function Photos({ photos }: { photos: Blob[] }) {
  const { t } = useLang();
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = photos.map((p) => URL.createObjectURL(p));
    setUrls(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [photos]);
  if (urls.length === 0) return null;
  return (
    <div className="photos">
      {urls.map((url, i) => (
        <details key={url}>
          <summary>{t(T.yourPhotos)} {i + 1}</summary>
          <img src={url} alt={`${t(T.yourPhotos)} ${i + 1}`} />
        </details>
      ))}
    </div>
  );
}
