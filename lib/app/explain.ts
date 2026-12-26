/** Server side of the explanation: ask the model, check its wording, or use our template. */
import { formatDate, LONG_MONTHS } from "../rules/dates";
import { checkSentences, REQUIRED, templateSentences, type Rejection } from "../rules/explanation";
import { formatRupees } from "../rules/interest";
import type { ExplainCase, Placeholder } from "../rules/templates_ta";
import { UNIT } from "./strings";
import { draftExplanation } from "../sarvam/chat";
import { allowToday } from "./daily_cap";

const TIMEOUT_MS = 8_000; // for both attempts together
const ATTEMPTS = 2;

export interface Wording {
  /** Sentences with placeholders still in them. The phone fills in the values. */
  sentences: string[];
  source: "model" | "template";
  why: Rejection | "call_failed" | null;
}
export interface ExplainRequest {
  case: ExplainCase;
  facts: Partial<Record<Placeholder, string>>;
}

/** Each value must be exactly what our own formatting would write, so no other text can get through. */
function isMoney(text: string): boolean {
  const paise = Number(text.replace(/[₹,.]/g, "") || NaN);
  return Number.isSafeInteger(paise) && paise >= 0 && formatRupees(paise) === text;
}
function isDate(text: string): boolean {
  const [day = "", month = "", year = ""] = text.split(" ");
  const iso = `${year}-${String((LONG_MONTHS.ta as readonly string[]).indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
  try { return formatDate(iso, "ta") === text; } catch { return false; }
}
const isDays = (text: string) => /^(1 நாள்|([2-9]|[1-9]\d{1,4}) நாட்கள்)$/.test(text);
const isRate = (text: string) => Object.values(UNIT).some(({ ta }) => text.startsWith(`${ta} `) && /^\d{1,3}(\.\d{1,4})?%$/.test(text.slice(ta.length + 1)));
const FORM: Partial<Record<Placeholder, (text: string) => boolean>> = {
  INTEREST: isMoney, TOTAL: isMoney, SAVE: isMoney, DEADLINE: isDate, NEXT_SLAB_DATE: isDate, PAY_BY: isDate, DAYS_LEFT: isDays, NEXT_RATE: isRate,
};
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Accepts only what explainBody makes: a known case and its own facts, with nothing missing or added. */
export function readExplainRequest(body: unknown): ExplainRequest | null {
  if (!isObject(body) || Object.keys(body).length !== 2) return null;
  const { case: name, facts } = body;
  if (typeof name !== "string" || !Object.hasOwn(REQUIRED, name) || !isObject(facts)) return null;
  const wanted = REQUIRED[name as ExplainCase].filter((p) => FORM[p]);
  if (Object.keys(facts).length !== wanted.length) return null;
  if (!wanted.every((p) => Object.hasOwn(facts, p) && typeof facts[p] === "string" && FORM[p]!(facts[p]))) return null;
  return { case: name as ExplainCase, facts: facts as ExplainRequest["facts"] };
}

/** Null when the day's cap leaves no room for even one call. Every call to the model is counted. */
export async function wordExplanation({ case: name, facts }: ExplainRequest): Promise<Wording | null> {
  let why: Wording["why"] = null;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  // A reply takes about half a second and varies, so one more try is worth it.
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (!(await allowToday("chat"))) {
      if (attempt === 0) return null;
      break;
    }
    try {
      const checked = checkSentences(name, await draftExplanation(name, facts, REQUIRED[name], signal));
      if (checked.ok) return { sentences: checked.sentences, source: "model", why: null };
      why = checked.reason;
    } catch {
      why = "call_failed";
    }
  }
  return { sentences: templateSentences(name), source: "template", why };
}
