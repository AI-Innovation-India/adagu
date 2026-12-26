"use client";
import Link from "next/link";
import { useLang } from "../components/lang";
import { HOME, NOT_FOUND } from "../lib/app/strings";

export default function NotFound() {
  const { t } = useLang();
  return (
    <main className="not-found">
      <h1>{t(NOT_FOUND.title)}</h1>
      <p>{t(NOT_FOUND.text)}</p>
      <Link href="/" className="button main">{t(NOT_FOUND.home)}</Link>
      <Link href="/demo" className="button main second">{t(HOME.sample)}</Link>
    </main>
  );
}
