/** The only source of legal statements in the app. */
import data from "../../data/laws.json";

export interface LawRow {
  id: string;
  act: string;
  section: string;
  quote: string;
  /** One plain line that opens an answer. */
  short_en: string;
  short_ta: string;
  plain_en: string;
  plain_ta: string;
  source_url: string;
  page: number | null;
  /** True only when the wording was read at the source. Other rows are never shown. */
  verified: boolean;
  note: string | null;
}

export const LAWS: readonly LawRow[] = data.rows;

/** Must be on every screen that shows a law row. */
export const LEGAL_NOTICE = {
  en: "Information, not legal advice.",
  ta: "இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல.",
} as const;
