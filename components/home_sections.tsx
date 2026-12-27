"use client";
import type { ReactNode } from "react";
import { HOME, TALK } from "../lib/app/strings";
import { useLang } from "./lang";

const Icon = ({ children }: { children: ReactNode }) =>
  <svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">{children}</svg>;
/** A camera, a paper with a tick, and a rupee sign beside a calendar date. */
const ICONS = [
  <Icon key="photo"><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="3.6" /></Icon>,
  <Icon key="check"><path d="M5 3h10l4 4v14H5zM8.5 8H12M8.5 11.5H15" /><path d="m8.5 16.3 2.2 2.2 4.6-4.6" /></Icon>,
  <Icon key="see"><path d="M3 5.5h18V21H3zM3 10h18M8 3v4M16 3v4" /><path d="M9 12.5h6M9 14.8h6M10.2 12.5c3.4 0 3.4 3.8 0 3.8H9.4l3.6 3" strokeWidth="1.5" /></Icon>,
];

export function HowItWorks() {
  const { t } = useLang();
  return (
    <section id="how" className="how">
      <h2>{t(HOME.how)}</h2>
      <ol>
        {HOME.steps.map(({ title, text }, i) => (
          <li key={title.en}>{ICONS[i]}<div><h3>{t(title)}</h3><p>{t(text)}</p></div></li>
        ))}
      </ol>
    </section>
  );
}

export function TrustStrip() {
  const { t } = useLang();
  return (
    <section className="trust" aria-labelledby="trust">
      <h2 id="trust">{t(HOME.trust)}</h2>
      <ul>{HOME.promises.map((line) => <li key={line.en}>{t(line)}</li>)}</ul>
    </section>
  );
}

export function BuiltWith() {
  const { t } = useLang();
  return (
    <section className="built">
      <h2>{t(HOME.built)}</h2>
      <dl>{HOME.products.map(({ name, does }) => <div key={name}><dt lang="en">{name}</dt><dd>{t(does)}</dd></div>)}</dl>
    </section>
  );
}

export function AboutAndPrivacy({ talk }: { talk: boolean }) {
  const { t } = useLang();
  return (
    <>
      <section id="about" className="prose"><h2>{t(HOME.about)}</h2>{HOME.aboutText.map((p) => <p key={p.en}>{t(p)}</p>)}</section>
      <section id="privacy" className="prose"><h2>{t(HOME.privacy)}</h2>{HOME.privacyText.map((p) => <p key={p.en}>{t(p)}</p>)}{talk && <p>{t(TALK.privacy)}</p>}</section>
    </>
  );
}
