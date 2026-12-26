/** Translates one printed sentence that the person asked for. It keeps nothing and never logs the text. */
import { allowToday, capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { mark, withTrace } from "../../../lib/app/trace_log";
import { checkTerm, TERM_LANGS, termSource, writeOut, type TermLang } from "../../../lib/rules/term";
import { causeOf } from "../../../lib/sarvam/client";
import { translate } from "../../../lib/sarvam/translate";

export const maxDuration = 20;
const TIMEOUT_MS = 12_000;
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const POST = withTrace("translate", async (request: Request): Promise<Response> => {
  const refused = gate(request, "translate");
  if (refused) return refused;
  const body = await withBody(request, 5_000);
  const { text, to } = ((await body?.json().catch(() => null)) ?? {}) as { text?: unknown; to?: unknown };
  if (typeof text !== "string" || !TERM_LANGS.includes(to as TermLang)) return reply({ error: "bad_request" }, 400);
  const from = termSource(text, to as TermLang);
  if (!from) return reply({ error: "bad_request" }, 400);
  if (!(await allowToday("translate"))) return capReached();
  try {
    const translated = await translate(writeOut(text), to as TermLang, from, TIMEOUT_MS);
    const fault = checkTerm(text, translated, to as TermLang);
    if (fault) mark({ fallback: true, cause: fault });
    // Null: the check failed, so the phone goes on showing only the printed sentence.
    return reply({ text: fault ? null : translated });
  } catch (error) {
    mark({ cause: causeOf(error) });
    return reply({ error: "translate_failed" }, 502);
  }
});
