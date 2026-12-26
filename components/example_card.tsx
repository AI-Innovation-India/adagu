"use client";
import Link from "next/link";
import type { ExampleFigures } from "../lib/app/example";
import { fill, HOME, KIND, T } from "../lib/app/strings";
import { formatDate } from "../lib/rules/dates";
import { formatRupees } from "../lib/rules/interest";
import { useLang } from "./lang";

/** What a result looks like, before pressing anything. Opens the sample it comes from. */
export function ExampleCard({ example: { asOf, principalPaise, totalPaise, savingPaise, payBy } }: { example: ExampleFigures }) {
  const { t, lang } = useLang();
  return (
    <Link href="/demo/T1" className="figure example-card">
      <p className="tag">{HOME.example}</p>
      <p className="as-of">{t(KIND.pawn_ticket)} · {fill(t(T.asOf), { date: formatDate(asOf, lang) })}</p>
      <dl>
        <div><dt>{t(HOME.exampleLoan)}</dt><dd>{formatRupees(principalPaise)}</dd></div>
        <div><dt>{t(HOME.exampleTotal)}</dt><dd className="most">{formatRupees(totalPaise)}</dd></div>
      </dl>
      <p className="save">{fill(t(HOME.exampleSaves), { date: formatDate(payBy, lang), amount: formatRupees(savingPaise) })}</p>
    </Link>
  );
}
