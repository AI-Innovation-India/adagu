import type { ExplainCase, Placeholder } from "../rules/templates_ta";
import { SarvamError, sarvamFetch } from "./client";

export const CHAT_MODEL = "sarvam-105b";

interface ChatResponse {
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
}

/** Asks Sarvam-105B for JSON that follows a schema. */
export async function chatJson(options: {
  name: string;
  schema: Record<string, unknown>;
  system: string;
  user: string;
  /** Null turns thinking off, which is faster. */
  reasoning: "low" | null;
  signal?: AbortSignal;
}): Promise<unknown> {
  const response = (await sarvamFetch("chat", "/v2/chat/completions", {
    method: "POST",
    ...(options.signal && { signal: options.signal }),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.user },
      ],
      reasoning_effort: options.reasoning,
      temperature: 0,
      max_tokens: 6000,
      response_format: {
        type: "json_schema",
        json_schema: { name: options.name, strict: true, schema: options.schema },
      },
    }),
  })) as ChatResponse;
  const choice = response.choices?.[0];
  if (choice?.finish_reason === "length") throw new SarvamError("chat", 200, "reply_cut_off");
  try {
    return JSON.parse(choice?.message?.content ?? "");
  } catch {
    throw new SarvamError("chat", 200, "reply_not_json");
  }
}

const MEANING: Partial<Record<Placeholder, string>> = {
  INTEREST: "interest in rupees (use the word வட்டி)",
  TOTAL: "total in rupees (use the word மொத்தம்)",
  DEADLINE: "the last date (use the words கடைசித் தேதி)",
  DAYS_LEFT: "the days left (write இன்னும் before it)",
  STILL_REDEEMABLE: "a finished Tamil sentence we wrote",
  NEXT_SLAB_DATE: "a date (use the words வட்டி விகிதம் in the same sentence)",
  PAY_BY: "a date (write அன்று கட்டினால் after it)",
  SAVE: "rupees saved (use the word மிச்சம்)",
};
const ONE = "interest up to today: INTEREST";
const TWO = "principal and interest together, the total to pay: TOTAL";
/** What each sentence should say, in order. */
const PLAN: Record<ExplainCase, { situation: string; sentences: string[] }> = {
  ticket_open: { situation: "A pawn ticket with plenty of time left", sentences: [ONE, TWO, "the last date to redeem the jewel: DEADLINE", "how long is still left: DAYS_LEFT"] },
  ticket_close: { situation: "A pawn ticket whose last date is near", sentences: [ONE, TWO, "the last date to redeem the jewel: DEADLINE, and only this long is left: DAYS_LEFT", "please get the money ready and go to the shop before then"] },
  ticket_last_day: { situation: "A pawn ticket whose last date is today", sentences: [ONE, TWO, "the last date to redeem the jewel: DEADLINE, which is today", "please go to the shop today and redeem it"] },
  ticket_past: { situation: "A pawn ticket whose last date has passed", sentences: ["the last date to redeem the jewel: DEADLINE, and then say it has passed with the word முடிந்துவிட்டது", "only the placeholder {STILL_REDEEMABLE} and a full stop, nothing else", ONE, "the total to pay: TOTAL, and please go to the shop today"] },
  letter_next: { situation: "A gold loan letter from a finance company, with a higher interest rate starting soon", sentences: [ONE, TWO, "from NEXT_SLAB_DATE a higher interest rate applies", "if they pay the interest before that, on PAY_BY, they save SAVE"] },
  letter_next_no_saving: { situation: "A gold loan letter from a finance company, with another interest rate starting later", sentences: [ONE, TWO, "the next interest rate starts on NEXT_SLAB_DATE"] },
  letter_top: { situation: "A gold loan letter from a finance company, already on its last interest rate", sentences: [ONE, TWO, "the last interest rate in the letter applies now", "interest grows every day, so paying soon is better"] },
};

/** Asks for the wording only. The reply is untrusted: the caller must run checkSentences on it. */
export async function draftExplanation(
  name: ExplainCase, facts: Partial<Record<Placeholder, string>>, required: readonly Placeholder[], signal: AbortSignal,
): Promise<unknown> {
  const reply = await chatJson({
    name: "explanation",
    reasoning: "low",
    signal,
    schema: {
      type: "object",
      properties: { sentences: { type: "array", items: { type: "string" }, description: "3 or 4 short Tamil sentences" } },
      required: ["sentences"],
      additionalProperties: false,
    },
    system: [
      "You write short, polite, spoken Tamil for an elderly person in Tamil Nadu. Reply in Tamil script only. Never copy these English notes into the reply.",
      "You get a list of points. Write one short, complete Tamil sentence for each point, in the same order. Add nothing else.",
      "Words in curly braces, such as {INTEREST}, are placeholders. Our code later replaces them with an amount, a date or a number of days. Copy each one exactly, once, in the sentence for its point. Put the Tamil words first and the placeholder after them, with a space before it and no letters joined to it.",
      "Good: இன்று வரை வட்டி {INTEREST}. Good: திரும்பக் கட்டக் கடைசித் தேதி {DEADLINE}. Bad: {INTEREST} வட்டி.",
      "Never write a number, a digit, a Tamil number word or the word ஒரு. Never write ரூபாய் or நாட்கள்; the placeholders include them.",
      "Never mention law, rights, auctions, sale or losing the jewel.",
    ].join("\n"),
    user: [
      `Situation: ${PLAN[name].situation}.`,
      `Points:\n${PLAN[name].sentences.map((s, i) => `(${"abcd"[i]}) ${s.replace(/\b[A-Z_]{4,}\b/g, "{$&}").replace("{{", "{").replace("}}", "}")}`).join("\n")}`,
      `Facts, only so that you understand the placeholders: ${JSON.stringify(facts)}`,
      `Placeholders to use: ${required.map((p) => `{${p}} = ${MEANING[p]}`).join("; ")}.`,
      "Now write the sentences in Tamil.",
    ].join("\n\n"),
  });
  return (reply as { sentences?: unknown } | null)?.sentences;
}
