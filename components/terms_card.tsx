"use client";
import { useState } from "react";
import { AskError, translateTerm } from "../lib/app/ask";
import type { Result } from "../lib/app/result";
import { T, TERMS } from "../lib/app/strings";
import { newTrace, reportFault } from "../lib/app/trace";
import { termSource, type TermLang } from "../lib/rules/term";
import { answerIn, line } from "../lib/rules/translated";
import { LANG_NAME, useAnswerLang } from "./answer_lang";
import { useLang } from "./lang";
import { useSite } from "./site";
import { TraceId } from "./trace";

type State = { at: "asking" } | { at: "done"; text: string | null } | { at: "failed"; problem: "too_many" | "daily_cap" | "translate_failed"; trace: string };

/** The paper's own sentences, as they were read. The ticket's reading has no auction clause, so a ticket has only its interest rule. */
export function printedTerms({ facts }: Result): { id: "rule" | "default"; text: string }[] {
  const terms = facts.kind === "pawn_ticket" ? [{ id: "rule" as const, text: facts.interestRule }] : [{ id: "rule" as const, text: facts.slabRule }, { id: "default" as const, text: facts.defaultClause }];
  return terms.flatMap(({ id, text }) => (text?.trim() ? [{ id, text: text.trim() }] : []));
}

/** The printed interest rule and the clause on not paying, each with a button that translates it, live, into the answer language. */
export function TermsCard({ result }: { result: Result }) {
  const { t } = useLang();
  const { demo, demoOnly } = useSite();
  const { answerLang } = useAnswerLang();
  const terms = printedTerms(result);
  if (terms.length === 0) return null;
  const offered = !demoOnly && terms.some(({ text }) => termSource(text, answerLang));
  return (
    <section className="terms">
      <h2>{t(result.kind === "pawn_ticket" ? TERMS.onTicket : TERMS.onLetter)}</h2>
      {terms.map(({ id, text }) => <Term key={`${id} ${text}`} label={t(TERMS[id])} text={text} to={answerLang} />)}
      {offered && <p className="hint">{t(demo ? TERMS.privacySample : TERMS.privacy)}</p>}
    </section>
  );
}

function Term({ label, text, to }: { label: string; text: string; to: TermLang }) {
  const { t } = useLang();
  const { demoOnly } = useSite();
  // One for each language, so going back to a language does not send the sentence again.
  const [states, setStates] = useState<Partial<Record<TermLang, State>>>({});
  const state = states[to];
  const press = async () => {
    if (state?.at === "asking") return;
    const show = (next: State) => setStates((all) => ({ ...all, [to]: next }));
    const trace = newTrace();
    show({ at: "asking" });
    try {
      show({ at: "done", text: await translateTerm(text, to, trace) });
    } catch (error) {
      const problem = error instanceof AskError && (error.problem === "too_many" || error.problem === "daily_cap") ? error.problem : "translate_failed";
      void reportFault({ trace, step: "translate", error: problem });
      show({ at: "failed", problem, trace });
    }
  };
  return (
    <div className="term">
      <h3>{label}</h3>
      <blockquote lang={/\p{Script=Tamil}/u.test(text) ? "ta" : "en"}>{text}</blockquote>
      {!demoOnly && termSource(text, to) && state?.at !== "done" && (
        <button type="button" onClick={press} aria-disabled={state?.at === "asking"}>
          {state?.at === "asking" ? t(TERMS.asking) : <span>{t(TERMS.translate)} (<span lang={to}>{LANG_NAME[to]}</span>)</span>}
        </button>
      )}
      <div aria-live="polite">
        {state?.at === "done" && state.text === null && <p className="notice">{t(TERMS.failedCheck)}</p>}
        {state?.at === "done" && state.text !== null && <><p lang={to} className="words">{state.text}</p><MachineNote to={to} /></>}
        {state?.at === "failed" && <><p className="error">{t(TERMS[state.problem])}</p><TraceId id={state.trace} /></>}
      </div>
    </div>
  );
}

function MachineNote({ to }: { to: TermLang }) {
  const { t } = useLang();
  const machine = to === "ta" ? null : answerIn(to, [line("machine")]);
  return <p className="hint machine">{machine && <><span lang={machine.lang}>{machine.shown}</span> </>}{t(T.machineTranslated)}</p>;
}
