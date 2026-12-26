/** Server side of a question about one ticket: work out its facts, let the model choose from them, check everything. */
import { ABOUT, answerQuestion } from "../sarvam/chat";
import { mayPass, SarvamError } from "../sarvam/client";
import { answerFrom, checkAnswer, factsFor, lawsFor, type AnswerRejection, type FactId, type Reply } from "../rules/answer";
import { isIsoDate } from "../rules/dates";
import { CONVENTIONS } from "../rules/pawn";
import { MAX_QUESTION } from "./ask_body";
import { allowToday } from "./daily_cap";
import type { Confirmed } from "./draft";
import { resultFor, type Result } from "./result";

const TIMEOUT_MS = 12_000; // for both attempts together
const ATTEMPTS = 2;
const MOST_FACTS = 2;
const BUSY_WAIT_MS = 1_500;
const MOST_LAWS = 2;

type Test = (value: unknown) => boolean;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const fits = (value: unknown, form: Record<string, Test>) =>
  isObject(value) && Object.keys(value).length === Object.keys(form).length && Object.entries(form).every(([k, test]) => Object.hasOwn(value, k) && test(value[k]));
const whole: Test = (v) => Number.isSafeInteger(v) && (v as number) >= 0;
const orNull = (test: Test): Test => (v) => v === null || test(v);
const oneOf = (...all: readonly unknown[]): Test => (v) => all.includes(v);
const isDate: Test = (v) => typeof v === "string" && isIsoDate(v);
const RATE = { rate: ((v) => typeof v === "string" && /^\d{1,3}(\.\d{1,4})?$/.test(v)) as Test, unit: oneOf("per_month", "per_annum") };
const BASE = { principalPaise: whole, startDate: isDate };
const FORM: Record<Confirmed["kind"], Record<string, Test>> = {
  pawn_ticket: {
    kind: oneOf("pawn_ticket"), ...BASE, ...RATE, convention: oneOf(...CONVENTIONS), agreedMonths: orNull(whole), receivedPaise: orNull(whole),
    extraChargesPaise: whole, hasTamil: oneOf(true, false, null), hasEnglish: oneOf(true, false, null),
  },
  gold_loan_letter: {
    kind: oneOf("gold_loan_letter"), ...BASE, processingFeePaise: whole,
    slabs: (v) => Array.isArray(v) && v.length <= 12 && v.every((row) => fits(row, { ...RATE, withinDays: orNull(whole) })),
  },
};

/** The question and the figures worked out here by lib/rules, or null if anything is missing, added or impossible. */
export function readQuestion(body: unknown): { question: string; result: Result } | null {
  if (!fits(body, { question: (v) => typeof v === "string" && v.trim() !== "" && v.length <= MAX_QUESTION, asOf: isDate, facts: isObject })) return null;
  const { question, asOf, facts } = body as { question: string; asOf: string; facts: Record<string, unknown> };
  if (facts.kind !== "pawn_ticket" && facts.kind !== "gold_loan_letter") return null;
  if (!fits(facts, FORM[facts.kind])) return null;
  const worked = resultFor({ ...facts, name: null, number: null } as unknown as Confirmed, asOf);
  return worked.ok ? { question: question.trim(), result: worked.result } : null;
}

export type Asked =
  | { kind: "answer"; reply: Reply; source: "model" | "template"; why: AnswerRejection | null }
  | { kind: "not_told" }
  | { kind: "failed"; code: string }
  | { kind: "daily_cap" };

const PERSON = "அக்கா|தங்கை|தங்கச்சி|தம்பி|அண்ண|அண்ணி|அம்மா|அப்பா|பாட்டி|தாத்தா|மாமா|மாமி|மாமனார்|அத்தை|சித்தி|சித்தப்பா|பெரியப்பா|பெரியம்மா|மச்சான்|கணவ|புருஷ|வீட்டுக்கார|மனைவி|பொண்டாட்டி|மகன்|மகள்|மகளோ|பையன்|பொண்ணு|பக்கத்து வீட்|நண்ப|தோழி|ஃப்ரெண்ட்|பிரெண்ட்";
const PAPER = "சீட்டு|லோன|கடன|அடகு|நகை";
/** "என் அக்காவோட சீட்டு", "my brother's loan". Not "அண்ணா, என் சீட்டு", which only addresses someone. */
const SOMEONE_ELSES = new RegExp(
  `(?:^|\\s)(?:${PERSON})[^\\s,.!?]*\\s+(?:(?!என்|எங்க|இந்த|இது)[^\\s,.!?]+\\s+)?(?:${PAPER})`
  + "|\\b(?:sister|brother|mother|father|mom|dad|friend|neighbou?r|husband|wife|son|daughter|uncle|aunt)(?:'s|’s)?\\s+(?:\\w+\\s+)?(?:ticket|loan|pawn|jewel|gold)", "iu");
/** Decided by code, because this ticket's figures given as somebody else's would look right and be wrong. */
export const isSomeoneElses = (question: string) => SOMEONE_ELSES.test(question.normalize("NFC"));

/** Null if the choice names anything that is not on offer. */
function readChoice(raw: unknown, result: Result): { told: boolean; facts: FactId[]; laws: string[]; sentences: unknown } | null {
  if (!isObject(raw) || !oneOf(...ABOUT)(raw.about) || typeof raw.someoneElses !== "boolean") return null;
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
  const { facts, laws = [], sentences } = raw;
  if (!strings(facts) || !strings(laws)) return null;
  const [offered, rows] = [factsFor(result), lawsFor(result)];
  if (!facts.every((id) => Object.hasOwn(offered, id)) || !laws.every((id) => rows.some((row) => row.id === id))) return null;
  if (new Set(facts).size !== facts.length || new Set(laws).size !== laws.length || facts.length > MOST_FACTS || laws.length > MOST_LAWS) return null;
  const inScope = !raw.someoneElses && (raw.about === "this_loan" || (raw.about === "law_and_auctions" && rows.length > 0));
  return { told: inScope && facts.length + laws.length > 0, facts: facts as FactId[], laws, sentences };
}

export async function answer({ question, result }: { question: string; result: Result }): Promise<Asked> {
  if (isSomeoneElses(question)) return { kind: "not_told" };
  const facts = factsFor(result);
  const rows = lawsFor(result);
  const shown = Object.fromEntries(Object.entries(facts).map(([id, f]) => [id, {
    meaning: f.meaning, value: Object.fromEntries(Object.entries(f.values).map(([p, v]) => [p, v.shown])), example: f.line,
  }]));
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let code = "unusable_choice";
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (!(await allowToday("chat"))) return attempt === 0 ? { kind: "daily_cap" } : { kind: "failed", code };
    const raw = await answerQuestion(question, result.kind === "pawn_ticket" ? "pawn ticket" : "gold loan letter", shown,
      Object.fromEntries(rows.map((row) => [row.id, row.plain_en])), signal)
      .catch(async (error: unknown) => {
        code = error instanceof SarvamError ? error.message : "unexpected error";
        if (attempt + 1 < ATTEMPTS && mayPass(error)) await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
        return null;
      });
    const choice = readChoice(raw, result);
    if (!choice) continue;
    if (!choice.told) return { kind: "not_told" };
    const laws = [...choice.laws];
    // A passed date never stands alone: the law says the jewel can still be redeemed until it is sold.
    if (choice.facts.includes("DEADLINE_PASSED") && !laws.includes("act-11-2") && rows.some((row) => row.id === "act-11-2")) laws.unshift("act-11-2");
    const checked = choice.facts.length === 0 ? { ok: true as const, sentences: [] } : checkAnswer(facts, choice.facts, choice.sentences);
    const sentences = checked.ok ? checked.sentences : choice.facts.map((id) => facts[id]!.line);
    const reply = { facts: choice.facts, sentences, laws };
    answerFrom(result, reply); // the phone will do the same; if it cannot, this throws here first
    return { kind: "answer", reply, source: checked.ok ? "model" : "template", why: checked.ok ? null : checked.reason };
  }
  return { kind: "failed", code };
}
