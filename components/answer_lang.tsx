"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { T } from "../lib/app/strings";
import type { LawRow } from "../lib/rules/laws";
import { answerIn, line, TEXT_ONLY, TRANSLATED, type Line, type TranslatedLang } from "../lib/rules/translated";
import { useLang } from "./lang";
import { LawSource } from "./law";
import { PlayButton } from "./play_button";
import { useSite } from "./site";

export type AnswerLang = "ta" | TranslatedLang;
export const LANG_NAME: Record<AnswerLang, string> = { ta: "தமிழ்", hi: "हिन्दी", te: "తెలుగు", kn: "ಕನ್ನಡ", ml: "മലയാളം", bn: "বাংলা", mr: "मराठी", gu: "ગુજરાતી", or: "ଓଡ଼ିଆ", pa: "ਪੰਜਾਬੀ" };
const KEY = "adagu-answer-lang";
const Context = createContext<{ answerLang: AnswerLang; picked: boolean; pick: (lang: AnswerLang) => void }>({ answerLang: "ta", picked: false, pick: () => {} });
/** picked: chosen by a tap on this screen, so the voice should wait for a tap too. */
export const useAnswerLang = () => useContext(Context);

/** The language of the answers and their voice on one result. The rest of the app stays in Tamil or English. */
export function AnswerLangProvider({ children, initial = "ta" }: { children: ReactNode; initial?: AnswerLang }) {
  const [answerLang, setLang] = useState<AnswerLang>(initial);
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    try {
      const kept = localStorage.getItem(KEY);
      if ((TRANSLATED as readonly (string | null)[]).includes(kept)) setLang(kept as TranslatedLang);
    } catch { /* storage is off: start in Tamil */ }
  }, []);
  const pick = (lang: AnswerLang) => {
    setLang(lang);
    setPicked(true);
    try { localStorage.setItem(KEY, lang); } catch { /* the choice lasts for this visit only */ }
  };
  return <Context value={{ answerLang, picked, pick }}>{children}</Context>;
}

export function AnswerLangPicker() {
  const { t } = useLang();
  const { answerLang, pick } = useAnswerLang();
  return (
    <div className="answer-lang">
      <div role="group" aria-labelledby="answer-lang">
        <p id="answer-lang">{t(T.answerLang)}</p>
        <div className="choices">
          {(["ta", ...TRANSLATED] as const).map((lang) => (
            <button key={lang} type="button" lang={lang} aria-pressed={answerLang === lang} onClick={() => pick(lang)}>{LANG_NAME[lang]}</button>
          ))}
        </div>
      </div>
      <p className="hint">{t(T.answerLangNote)}</p>
    </div>
  );
}

/** The first two sentences carry an answer. Anything after them is a caution, and is styled smaller. */
export function Sentences({ text }: { text: string }) {
  const all = text.split(/(?<=[.!?।])\s+/u);
  return all.length <= 2 ? text : <>{all.slice(0, 2).join(" ")} <span className="rest">{all.slice(2).join(" ")}</span></>;
}

/** An answer in a translated language, with any law row in its original words, and its voice. */
export function OtherAnswer({ to, lines, laws, about, auto, live }: { to: TranslatedLang; lines: readonly Line[]; laws: readonly LawRow[]; about?: string; auto?: boolean; live?: boolean }) {
  const { t } = useLang();
  const { voice, demoOnly } = useSite();
  const text = lines.length > 0 ? answerIn(to, lines) : null;
  const note = laws.length > 0 ? answerIn(to, [line("lawOriginal"), line("notAdvice")]) : null;
  const machine = answerIn(to, [line("machine")]);
  const lang = (text ?? note)?.lang ?? to;
  // The law's own words are in English, so the voice only says that they are on the screen.
  const spoken = [text, note].filter((part) => part?.lang === lang).map((part) => part!.spoken).join(" ");
  const textOnly = (TEXT_ONLY as readonly string[]).includes(lang) && !voice?.[spoken];
  const canSpeak = textOnly ? false : live ? !demoOnly : voice ? Boolean(voice[spoken]) : true;
  return (
    <>
      {text && <p lang={text.lang} className="words"><Sentences text={text.shown} /></p>}
      {laws.map((row) => <div key={row.id} className="law"><blockquote lang="en">{row.quote}</blockquote><LawSource row={row} /></div>)}
      {note && <p lang={note.lang} className="law-note">{note.shown}</p>}
      {text?.fellBack && <p className="notice">{t(text.fellBack.endsWith("not_yet") ? T.notTranslatedYet : T.translationFailed)}</p>}
      {canSpeak ? <PlayButton key={spoken} text={spoken} lang={lang} about={about} auto={auto} live={live} /> : <p className="hint">{t(textOnly ? T.textOnly : T.noVoiceInLang)}</p>}
      {text && !text.fellBack && <p className="hint machine"><span lang={machine.lang}>{machine.shown}</span> {t(T.machineTranslated)}</p>}
    </>
  );
}
