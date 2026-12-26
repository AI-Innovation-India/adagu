"use client";
import { useRef, useState, type FormEvent } from "react";
import type { Result } from "../lib/app/result";
import { COMPARE, fill, T, UNIT } from "../lib/app/strings";
import { compareRate, quotedRate, type Comparison } from "../lib/rules/compare";
import { formatDate } from "../lib/rules/dates";
import { formatRupees, type Rate } from "../lib/rules/interest";
import type { RateUnit } from "../lib/rules/normalise";
import { useLang } from "./lang";

type Shown = { at: "nothing" } | { at: "problem"; which: "badRate" | "noUnit" | "noDays" } | { at: "compared"; is: Comparison; example: boolean };

/** Works out everything on the phone. The rate is kept only while this screen is open. */
export function CompareCard({ result, example }: { result: Result; example?: Rate }) {
  const { t, lang } = useLang();
  const [text, setText] = useState("");
  const [unit, setUnit] = useState<RateUnit | null>(null);
  const [shown, setShown] = useState<Shown>({ at: "nothing" });
  const field = useRef<HTMLInputElement>(null);

  const compare = (typed: string, per: RateUnit | null, isExample = false) => {
    if (!per) return setShown({ at: "problem", which: "noUnit" });
    const quote = quotedRate(typed, per);
    if (!quote) {
      field.current?.focus();
      return setShown({ at: "problem", which: "badRate" });
    }
    const is = compareRate(result, quote);
    setShown(is ? { at: "compared", is, example: isExample } : { at: "problem", which: "noDays" });
  };
  const submit = (event: FormEvent) => { event.preventDefault(); compare(text, unit); };
  // A figure must never stand beside a rate it was not worked out from.
  const change = (then: () => void) => { then(); setShown({ at: "nothing" }); };

  return (
    <section className="compare">
      <h2>{t(COMPARE.title)}</h2>
      <p className="hint">{t(COMPARE.onPhone)}</p>
      {example && (
        <button type="button" className="example" onClick={() => { setText(example.rate); setUnit(example.unit); compare(example.rate, example.unit, true); }}>
          {fill(t(COMPARE.example), { rate: example.rate, unit: t(UNIT[example.unit]).toLowerCase() })}
        </button>
      )}
      <form onSubmit={submit} noValidate>
        <label htmlFor="quoted">{t(COMPARE.rate)}</label>
        <input ref={field} id="quoted" type="text" inputMode="decimal" autoComplete="off" maxLength={8} value={text}
          aria-invalid={shown.at === "problem" && shown.which === "badRate"} onChange={(event) => change(() => setText(event.target.value))} />
        <fieldset>
          <legend>{t(COMPARE.unit)}</legend>
          <div className="inline">
            {(["per_month", "per_annum"] as const).map((per) => (
              <label key={per} className="choice"><input type="radio" name="quoted-unit" checked={unit === per} onChange={() => change(() => setUnit(per))} />{t(UNIT[per])}</label>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={!text.trim()}>{t(COMPARE.go)}</button>
      </form>
      <div className="outcome" aria-live="polite">
        {shown.at === "problem" && <p className="error">{t(COMPARE[shown.which])}</p>}
        {shown.at === "compared" && <Compared kind={result.kind} asOf={formatDate(result.asOf, lang)} {...shown} />}
      </div>
    </section>
  );
}

function Compared({ kind, asOf, is, example }: { kind: Result["kind"]; asOf: string; is: Comparison; example: boolean }) {
  const { t } = useLang();
  const way = is.differencePaise > 0 ? COMPARE.less : is.differencePaise < 0 ? COMPARE.more : COMPARE.same;
  return (
    <div className="compared" data-figure="compare">
      {example && <p className="tag">{t(COMPARE.exampleTag)}</p>}
      <p>{t(way)}</p>
      {is.differencePaise !== 0 && <p className="amount">{formatRupees(Math.abs(is.differencePaise))}</p>}
      <p className="as-of">{fill(t(T.asOf), { date: asOf })} · {fill(t(T.daysSoFar), { n: is.days })}</p>
      <dl>
        <div><dt>{t(kind === "pawn_ticket" ? COMPARE.hereTicket : COMPARE.hereLetter)}</dt><dd>{formatRupees(is.herePaise)}</dd></div>
        <div><dt>{fill(t(COMPARE.there), { unit: t(UNIT[is.quote.unit]).toLowerCase(), rate: is.quote.rate })}</dt><dd>{formatRupees(is.therePaise)}</dd></div>
      </dl>
      {is.byMonth && <p>{t(COMPARE.byMonth)}</p>}
      <p>{t(COMPARE.owedStays)}</p>
      <p className="leaves-out">{t(COMPARE.leavesOut)} {t(COMPARE.askLender)}</p>
    </div>
  );
}
