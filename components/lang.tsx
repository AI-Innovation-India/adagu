"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Lang } from "../lib/app/strings";
import type { Text } from "../lib/rules/flags";

const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({ lang: "ta", setLang: () => {} });
const KEY = "adagu-lang";

/** Tamil unless the person has chosen English on this phone. */
export function LangProvider({ children, initial = "ta" }: { children: ReactNode; initial?: Lang }) {
  const [lang, setState] = useState<Lang>(initial);
  useEffect(() => {
    try { if (localStorage.getItem(KEY) === "en") setState("en"); } catch { /* storage is off: stay in Tamil */ }
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = (next: Lang) => {
    setState(next);
    try { localStorage.setItem(KEY, next); } catch { /* the choice lasts for this visit only */ }
  };
  return <LangContext value={{ lang, setLang }}>{children}</LangContext>;
}

export function useLang() {
  const { lang, setLang } = useContext(LangContext);
  return { lang, setLang, t: (text: Text) => text[lang] };
}
