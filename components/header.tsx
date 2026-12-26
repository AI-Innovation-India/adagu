"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "./lang";

export function Header() {
  const { lang, setLang } = useLang();
  const home = usePathname() === "/"; // where the name is the first thing to see
  return (
    <header className={`top ${home ? "home" : ""}`}>
      <Link href="/" className="brand" aria-label="Adagu, home">அடகு <span lang="en">Adagu</span></Link>
      <button type="button" className="lang" onClick={() => setLang(lang === "ta" ? "en" : "ta")} lang={lang === "ta" ? "en" : "ta"}>
        {lang === "ta" ? "English" : "தமிழ்"}
      </button>
    </header>
  );
}
