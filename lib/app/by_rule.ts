/**
 * Questions whose answer is settled by code, without asking the model. Each pattern is narrow: a
 * question that also asks something else goes to the model, which has the same facts to pick from.
 */
import { lawsFor, type FactId, type Facts } from "../rules/answer";
import type { Result } from "./result";

const INTEREST = /வட்டி|interest/iu;
const HOW_MUCH_IN_ALL = /மொத்த|முழு|அசல|total|principal|\bfull\b/iu;
const PAYING_EARLY = /கட்டினா|கட்டலா|கட்டட்டு|கட்டிட்டா|மிச்ச|\bif i pay\b|\bsave\b/iu;

/** The shop keeping interest back from the loan before any is due. */
const IN_ADVANCE = /முன்கூட்டி|முன்னாடியே|முன்பே|முதல்லயே|முன்பண|அட்வான்ஸ|(?:முதல்|மொத|மொதல்)\s*(?:மாச|மாத)|\badvance\b|\bupfront\b|\bfirst month/iu;
const TAKES = /பிடி|புடி|கழிச்சுக்|கழிச்சிக்|கழிக்க|கழித்த|எடு|வாங்க|வாங்கி|கேக்|கேட்க|\b(?:deduct|take|takes|taken|cut|charge|keep|ask)/iu;

const ONLY_INTEREST = /வட்டி(?:ய|யை)?\s*(?:மட்டு|மட்டும்)|\bonly (?:the |pay )?(?:the )?interest|\binterest only|\bjust (?:the )?interest/iu;
const OR_ALL = /முழு|மொத்த|அசல|போது|கட்டினா|கட்டலா|\b(?:full|whole|all|enough|total|principal|can i pay)\b/iu;
const SAVED = /மிச்ச|\bsave\b/iu;
const GOES_UP = /ஏறு|ஏறும்|கூடும்|உயரு|அதிகமா|\b(?:go|goes|going) up\b|\bincrease/iu;
const THIS_MONTH = /இந்த\s*(?:மாச|மாத)|\bthis month/iu;
const NEXT_MONTH = /அடுத்த\s*(?:மாச|மாத)|ஒரு\s*(?:மாச|மாத)\S*\s*(?:கழி|பிற|அப்புற)|\bnext month|\b(?:a|one) month (?:later|from now)/iu;
const GOLD_PRICE_FALLS = /(?:தங்க|நகை|gold)[^?]*(?:வில|மதிப்ப|price|value)[^?]*(?:குறை|கொறை|இறங்|எறங்|விழு|சரி(?:ஞ்|ந்)|fall|drop|down|lower|less)/iu;

/** The last date, an auction or the law. For a bank or finance company loan all three are in its own agreement. */
const LAST_DATE_OR_LAW = /கடைசி\s*(?:தேதி|நாள்|டேட்)|லாஸ்ட்\s*டேட்|ஏல|சட்ட|விதி|\blast (?:date|day)\b|\bdeadline|\bauction|\blaw|\blegal|\brules?\b|\bredeem by\b/iu;

export type Ruled = { facts: FactId[]; laws: string[] } | "not_told" | null;

/** What answers it, "not_told" when code knows the letter does not say, or null when the model must choose. */
export function byRule(question: string, result: Result, facts: Facts): Ruled {
  const text = question.normalize("NFC");
  const has = (id: FactId) => facts[id] !== undefined;
  if (has("COMPANY_LOAN") && LAST_DATE_OR_LAW.test(text) && !INTEREST.test(text) && !HOW_MUCH_IN_ALL.test(text)) return { facts: ["COMPANY_LOAN"], laws: [] };
  if (result.kind === "pawn_ticket") {
    const asked = INTEREST.test(text) && IN_ADVANCE.test(text) && TAKES.test(text) && !PAYING_EARLY.test(text);
    return asked && lawsFor(result).some((row) => row.id === "act-7-2") ? { facts: [], laws: ["act-7-2"] } : null;
  }
  if (GOLD_PRICE_FALLS.test(text)) return has("GOLD_PRICE_CLAUSE") ? { facts: ["GOLD_PRICE_CLAUSE"], laws: [] } : "not_told";
  if (ONLY_INTEREST.test(text) && OR_ALL.test(text)) return { facts: ["INTEREST_ONLY", "INTEREST_OR_TOTAL"], laws: [] };
  const saving: FactId | undefined = has("SAVING") ? "SAVING" : has("SAVING_TODAY") ? "SAVING_TODAY" : undefined;
  // Every question about a later day, or what paying early saves, has the same answer when the rule is not clear.
  if (has("RULE_UNCLEAR") && (SAVED.test(text) || NEXT_MONTH.test(text) || (THIS_MONTH.test(text) && INTEREST.test(text) && !HOW_MUCH_IN_ALL.test(text)))) return { facts: ["RULE_UNCLEAR"], laws: [] };
  if (saving && SAVED.test(text)) return { facts: [...(GOES_UP.test(text) && has("HIGHER_RATE_FROM") ? ["HIGHER_RATE_FROM" as const] : []), saving], laws: [] };
  const [thisOne, nextOne] = [THIS_MONTH.test(text), NEXT_MONTH.test(text)];
  if (nextOne && !thisOne && has("NEXT_MONTH")) return { facts: ["NEXT_MONTH"], laws: [] };
  if (thisOne && !nextOne && INTEREST.test(text) && !HOW_MUCH_IN_ALL.test(text)) return { facts: ["MONTH_INTEREST"], laws: [] };
  return null;
}
