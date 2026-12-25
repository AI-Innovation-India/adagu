/** Server side of the explanation: ask the model, check its wording, or use our template. */
import { LONG_MONTHS } from "../rules/dates";
import { checkSentences, REQUIRED, templateSentences, type Rejection } from "../rules/explanation";
import type { ExplainCase, Placeholder } from "../rules/templates_ta";
import { draftExplanation } from "../sarvam/chat";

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

const MONEY = /^₹\d{1,3}(,\d{2,3})*\.\d{2}$/;
const DATE = new RegExp(`^\\d{1,2} (${LONG_MONTHS.ta.join("|")}) \\d{4}$`);
const FORM: Partial<Record<Placeholder, RegExp>> = {
  INTEREST: MONEY, TOTAL: MONEY, SAVE: MONEY, DEADLINE: DATE, NEXT_SLAB_DATE: DATE, PAY_BY: DATE, DAYS_LEFT: /^\d{1,5} (நாள்|நாட்கள்)$/,
};

/** Accepts only a known case with well-formed values, so nothing else can be passed on to the model. */
export function readExplainRequest(body: unknown): ExplainRequest | null {
  const { case: name, facts } = (body ?? {}) as { case?: unknown; facts?: Record<string, unknown> };
  if (typeof name !== "string" || !Object.hasOwn(REQUIRED, name) || typeof facts !== "object" || facts === null) return null;
  const wanted = REQUIRED[name as ExplainCase].filter((p) => FORM[p]);
  if (Object.keys(facts).length !== wanted.length) return null;
  if (!wanted.every((p) => typeof facts[p] === "string" && FORM[p]!.test(facts[p]))) return null;
  return { case: name as ExplainCase, facts: facts as ExplainRequest["facts"] };
}

export async function wordExplanation({ case: name, facts }: ExplainRequest): Promise<Wording> {
  let why: Wording["why"] = null;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  // A reply takes about half a second and varies, so one more try is worth it.
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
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
