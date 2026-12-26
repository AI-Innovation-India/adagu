"use client";
import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { DEMO_DATE } from "../lib/app/demo_date";
import { demoWords } from "../lib/app/demo_words";
import { fill, HOME, T } from "../lib/app/strings";
import { formatDate } from "../lib/rules/dates";
import { useLang } from "./lang";

interface Site {
  /** DEMO_ONLY=true when the site was built: nothing on screen offers a live call. */
  demoOnly: boolean;
  /** On demo screens, the saved voice file for each text. Null elsewhere. */
  voice: Record<string, string> | null;
}
const SiteContext = createContext<Site>({ demoOnly: false, voice: null });
export const useSite = () => {
  const site = useContext(SiteContext);
  return { ...site, demo: site.voice !== null, live: !site.demoOnly && site.voice === null };
};

/** Text as this screen says it: a sample names its own day instead of "today". */
export const useWords = () => {
  const { demo } = useSite();
  return demo ? demoWords : (text: string, _as?: "shown" | "spoken") => text;
};

export const SiteProvider = ({ demoOnly, children }: { demoOnly: boolean; children: ReactNode }) =>
  <SiteContext value={{ demoOnly, voice: null }}>{children}</SiteContext>;

/** Everything inside is demo: labelled on screen, with saved readings and voice. Only a question typed there is live, and labelled so. */
export function DemoFrame({ voice, children }: { voice: Record<string, string>; children: ReactNode }) {
  const { t, lang } = useLang();
  const { demoOnly } = useContext(SiteContext);
  return (
    <SiteContext value={{ demoOnly, voice }}>
      <div className="demo-label" role="note">
        <strong>DEMO / மாதிரி</strong>
        <span>{fill(t(T.demoNote), { date: formatDate(DEMO_DATE, lang) })}</span>
      </div>
      {children}
    </SiteContext>
  );
}

export function SiteFooter() {
  const { t } = useLang();
  return (
    <footer className="site-footer">
      <nav aria-label={t(HOME.pages)}>
        <Link href="/#about">{t(HOME.about)}</Link>
        <Link href="/#how">{t(HOME.how)}</Link>
        <Link href="/#privacy">{t(HOME.privacy)}</Link>
        <a href="https://github.com/AI-Innovation-India/adagu">{t(HOME.github)}</a>
      </nav>
      <p>{t(T.privacy)}</p>
      <p>{t(HOME.synthetic)}</p>
      <p lang="en">{HOME.hackathon}</p>
    </footer>
  );
}

export function LiveOff() {
  const { t } = useLang();
  return (
    <div className="notice">
      <p>{t(T.liveOff)}</p>
      <Link href="/demo" className="button">{t(T.trySample)}</Link>
    </div>
  );
}
