"use client";
import { useRef, useState, type FormEvent } from "react";
import type { Result } from "../lib/app/result";
import { COMPARE, fill, T, UNIT } from "../lib/app/strings";
import { canCompare, compareRate, quotedRate, wayOf, type Comparison } from "../lib/rules/compare";
import { formatDate } from "../lib/rules/dates";
import { formatRupees, type Rate } from "../lib/rules/interest";
import type { RateUnit } from "../lib/rules/normalise";
import { UNCLEAR } from "../lib/rules/templates_ta";
import { useLang } from "./lang";

type Shown = { at: "nothing" } | { at: "problem"; which: "badRate" | "noUnit" } | { at: "compared"; is: Comparison; example: boolean };

/** Works out everything on the phone. The rate is kept only while this screen is open. */
export function CompareCard({ result, example }: { result: Result; example?: Rate }) {
  const { t, lang } = useLang();
  const [text, setText] = useState("");
  const [unit, setUnit] = useState<RateUnit | null>(null);
  const [shown, setShown] = useState<Shown>({ at: "nothing" });
  const field = useRef<HTMLInputElement>(null);

  if (!canCompare(result)) return <section className="compare"><h2>{t(COMPARE.title)}</h2><p>{t(UNCLEAR)}</p></section>;

  const compare = (typed: string, per: RateUnit | null, isExample = false) => {
    if (!per) return setShown({ at: "problem", which: "noUnit" });
    const quote = quotedRate(typed, per);
    if (!quote) {
      field.current?.focus();
      return setShown({ at: "problem", which: "badRate" });
    }
    setShown({ at: "compared", is: compareRate(result, quote), example: isExample });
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
  const { t, lang } = useLang();
  const [before, after] = t(COMPARE[wayOf(is)]).split("{amount}");
  return (
    <div className="compared" data-figure="compare">
      {example && <p className="tag">{t(COMPARE.exampleTag)}</p>}
      <p className="headline">{before}{after !== undefined && <><strong className="amount">{formatRupees(Math.abs(is.monthDifferencePaise))}</strong>{after}</>}</p>
      <p>{fill(t(COMPARE.atRate), { rate: lang === "ta" ? `${UNIT[is.quote.unit].ta} ${is.quote.rate}%` : `${is.quote.rate}% ${UNIT[is.quote.unit].en.toLowerCase()}` })}</p>
      <p className="as-of">{fill(t(T.asOf), { date: asOf })}</p>
      {is.days > 0 && <p className="so-far">{fill(t(kind === "pawn_ticket" ? COMPARE.soFarTicket : COMPARE.soFarLetter), { here: formatRupees(is.herePaise), there: formatRupees(is.therePaise) })} {t(COMPARE.owedStays)}</p>}
      <p className="so-far">{t(COMPARE.leavesOut)} {t(COMPARE.askLender)}</p>
    </div>
  );
}
