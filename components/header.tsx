"use client";
import Link from "next/link";
import { useLang } from "./lang";

export function Header() {
  const { lang, setLang } = useLang();
  return (
    <header className="top">
      <Link href="/" className="brand" aria-label="Adagu, home">அடகு <span lang="en">Adagu</span></Link>
      <button type="button" className="lang" onClick={() => setLang(lang === "ta" ? "en" : "ta")} lang={lang === "ta" ? "en" : "ta"}>
        {lang === "ta" ? "English" : "தமிழ்"}
      </button>
    </header>
  );
}
