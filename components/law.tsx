"use client";
import { T } from "../lib/app/strings";
import type { LawRow } from "../lib/rules/laws";
import { useLang } from "./lang";

export function LawSource({ row }: { row: LawRow }) {
  const { t } = useLang();
  return (
    <p className="law-source">
      <a href={row.source_url} target="_blank" rel="noreferrer" aria-label={`${t(T.lawSource)}: ${row.act}, ${row.section}`}>
        <span lang="en">{row.act}, {row.section}</span>
      </a>
    </p>
  );
}

/** A row of data/laws.json with its citation. inTamil: inside a Tamil answer, whatever language the app is in. The screen that shows it must also show LEGAL_NOTICE. */
export function Law({ row, inTamil }: { row: LawRow; inTamil?: boolean }) {
  const { lang } = useLang();
  return (
    <div className="law">
      <p lang={inTamil ? "ta" : undefined}>{inTamil || lang === "ta" ? row.plain_ta : row.plain_en}</p>
      <LawSource row={row} />
    </div>
  );
}
