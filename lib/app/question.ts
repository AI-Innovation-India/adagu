/** Server side of a question about one ticket: work out its facts, let the model choose from them, check everything. */
import { ABOUT, answerQuestion } from "../sarvam/chat";
import { causeOf, mayPass } from "../sarvam/client";
import { answerFrom, checkAnswer, factsFor, lawsFor, withoutRepeats, type AnswerRejection, type FactId, type Reply } from "../rules/answer";
import { isIsoDate } from "../rules/dates";
import { SLAB_BASES } from "../rules/letter";
import { CONVENTIONS } from "../rules/pawn";
import { CLAUSE_KEPT, MAX_QUESTION } from "./ask_body";
import { byRule } from "./by_rule";
import { allowToday } from "./daily_cap";
import type { Confirmed } from "./draft";
import { resultFor, type Result } from "./result";
import { namesLoan, whoseTicket } from "./whose";
import { isPeriod, type Period } from "../rules/normalise";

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
    kind: oneOf("gold_loan_letter"), ...BASE, processingFeePaise: whole, slabBasis: oneOf(null, ...SLAB_BASES), goldPriceClause: oneOf(null, CLAUSE_KEPT),
    period: orNull((v) => fits(v, { n: whole, unit: oneOf("month", "day") }) && isPeriod(v as Period)),
    slabs: (v) => Array.isArray(v) && v.length <= 12 && v.every((row) => fits(row, { ...RATE, withinDays: orNull(whole) })),
  },
};

/** The question and the figures worked out here by lib/rules, or null if anything is missing, added or impossible. */
export function readQuestion(body: unknown): { question: string; result: Result } | null {
  if (!fits(body, { question: (v) => typeof v === "string" && v.trim() !== "" && v.length <= MAX_QUESTION, asOf: isDate, facts: isObject })) return null;
  const { question, asOf, facts } = body as { question: string; asOf: string; facts: Record<string, unknown> };
  if (facts.kind !== "pawn_ticket" && facts.kind !== "gold_loan_letter") return null;
  // Sent only for a bank or finance company loan.
  if (!fits(facts, "company" in facts ? { ...FORM[facts.kind], company: (v) => v === true && facts.kind === "pawn_ticket" } : FORM[facts.kind])) return null;
  const worked = resultFor({ ...facts, name: null, number: null } as unknown as Confirmed, asOf);
  return worked.ok ? { question: question.trim(), result: worked.result } : null;
}

export type Asked =
  | { kind: "answer"; reply: Reply; source: "model" | "template" | "rule"; why: AnswerRejection | null }
  | { kind: "not_told" }
  | { kind: "failed"; code: string }
  | { kind: "daily_cap" };

/** Null if the choice names anything that is not on offer. */
function readChoice(raw: unknown, result: Result): { told: boolean; facts: FactId[]; laws: string[]; sentences: unknown } | null {
  if (!isObject(raw) || !oneOf(...ABOUT)(raw.about) || typeof raw.differentTicket !== "boolean") return null;
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
  const { facts, laws = [], sentences } = raw;
  if (!strings(facts) || !strings(laws)) return null;
  const [offered, rows] = [factsFor(result), lawsFor(result)];
  if (!facts.every((id) => Object.hasOwn(offered, id) && !offered[id as FactId]!.codeOnly) || !laws.every((id) => rows.some((row) => row.id === id))) return null;
  if (new Set(facts).size !== facts.length || new Set(laws).size !== laws.length || facts.length > MOST_FACTS || laws.length > MOST_LAWS) return null;
  // A bank's or finance company's rules are in its own agreement, and that is what is said.
  if (raw.about === "law_and_auctions" && !raw.differentTicket && offered.COMPANY_LOAN) return { told: true, facts: ["COMPANY_LOAN"], laws: [], sentences: [] };
  const inScope = !raw.differentTicket && (raw.about === "this_loan" || (raw.about === "law_and_auctions" && rows.length > 0));
  return { told: inScope && facts.length + laws.length > 0, facts: facts as FactId[], laws, sentences };
}

/** What the law or a close last date adds to an answer, and the finished reply. Throws if the phone could not show it. */
function finish(result: Result, given: { facts: FactId[]; sentences: string[]; laws: string[] }, onScreen: boolean): Reply {
  const [all, rows] = [factsFor(result), lawsFor(result)];
  const facts = withoutRepeats(all, given.facts);
  const reply: Reply = { facts, sentences: facts.map((id) => given.sentences[given.facts.indexOf(id)]!), laws: [...given.laws], onScreen };
  const alsoLaw = (id: string) => { if (!reply.laws.includes(id) && rows.some((row) => row.id === id)) reply.laws.unshift(id); };
  // A passed date never stands alone: the law says the jewel can still be redeemed until it is sold.
  if (reply.facts.includes("DEADLINE_PASSED")) alsoLaw("act-11-2");
  // Nor does the cost of waiting, when waiting that long would go past the last date.
  if (all.PAY_BY_DEADLINE && reply.facts.some((id) => id === "PER_30_DAYS" || id === "PER_DAY")) {
    const said = reply.facts.indexOf("DEADLINE"); // the same date, so it is not said twice
    if (said >= 0) [reply.facts, reply.sentences].forEach((list) => list.splice(said, 1));
    reply.facts.push("PAY_BY_DEADLINE");
    reply.sentences.push(all.PAY_BY_DEADLINE.line);
    alsoLaw("act-12-1");
  }
  answerFrom(result, reply);
  return reply;
}

export async function answer({ question, result }: { question: string; result: Result }): Promise<Asked> {
  const whose = whoseTicket(question);
  if (whose === "different_ticket") return { kind: "not_told" };
  const facts = factsFor(result);
  const ruled = byRule(question, result, facts);
  if (ruled === "not_told") return { kind: "not_told" };
  if (ruled) {
    const sentences = ruled.facts.map((id) => facts[id]!.line);
    return { kind: "answer", reply: finish(result, { ...ruled, sentences }, whose === "relative"), source: "rule", why: null };
  }
  const rows = lawsFor(result);
  const settled = whose === "relative" ? "relative" : namesLoan(question) ? "own" : null;
  const shown = Object.fromEntries(Object.entries(facts).filter(([, f]) => !f.codeOnly).map(([id, f]) => [id, {
    meaning: f.meaning, value: Object.fromEntries(Object.entries(f.values).map(([p, v]) => [p, v.shown])), example: f.line,
  }]));
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let code = "unusable_choice";
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (!(await allowToday("chat"))) return attempt === 0 ? { kind: "daily_cap" } : { kind: "failed", code };
    const raw = await answerQuestion(question, result.kind === "pawn_ticket" && !facts.COMPANY_LOAN ? "pawn ticket" : "gold loan letter", shown,
      Object.fromEntries(rows.map((row) => [row.id, row.plain_en])), settled, signal)
      .catch(async (error: unknown) => {
        code = causeOf(error);
        if (attempt + 1 < ATTEMPTS && mayPass(error)) await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
        return null;
      });
    const choice = readChoice(raw, result);
    if (!choice) continue;
    if (!choice.told) return { kind: "not_told" };
    const free = choice.facts.filter((id) => !facts[id]!.fixed);
    const wording = Array.isArray(choice.sentences) ? choice.sentences.filter((_, i) => !facts[choice.facts[i]!]?.fixed) : choice.sentences;
    const checked = free.length === 0 ? { ok: true as const, sentences: [] } : checkAnswer(facts, free, wording);
    const sentences = choice.facts.map((id) => (checked.ok ? checked.sentences[free.indexOf(id)] : undefined) ?? facts[id]!.line);
    const reply = finish(result, { facts: choice.facts, sentences, laws: choice.laws }, whose === "relative");
    const ours = !checked.ok || (free.length === 0 && choice.facts.length > 0);
    return { kind: "answer", reply, source: ours ? "template" : "model", why: checked.ok ? null : checked.reason };
  }
  return { kind: "failed", code };
}
