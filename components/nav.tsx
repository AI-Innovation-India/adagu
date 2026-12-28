"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { T } from "../lib/app/strings";
import { useLang } from "./lang";

/**
 * Some pages show several screens in turn, such as confirm and result. Each one is its own entry
 * in the browser's history (?screen=…), so Android's back gesture goes back one screen, as the
 * back button does. It is done without the router, which would ask the server first.
 */
export type Screen = "check" | "reading" | "result";
const CHANGED = "adagu-screen";

const subscribe = (changed: () => void) => {
  for (const event of ["popstate", CHANGED]) window.addEventListener(event, changed);
  return () => { for (const event of ["popstate", CHANGED]) window.removeEventListener(event, changed); };
};
const current = () => new URLSearchParams(window.location.search).get("screen");

/** The screen named in the address, or null for the page's first one. */
export const useScreen = () => useSyncExternalStore(subscribe, current, () => null);

const ticketId = () => /^\/ticket\/(\w+)$/.exec(window.location.pathname)?.[1] ?? null;
/** The ticket named in the address. */
export function useTicketId(): string | null {
  // A link from the ticket back to the scan page stays on the same page for the router, and fires no event.
  const path = usePathname();
  useEffect(() => { window.dispatchEvent(new Event(CHANGED)); }, [path]);
  return useSyncExternalStore(subscribe, ticketId, () => null);
}

/** Shows a ticket's confirm screen from the scan page, without loading another page. */
export function openTicket(id: string, how: "push" | "replace"): void {
  window.history[how === "push" ? "pushState" : "replaceState"](null, "", `/ticket/${id}?screen=check`);
  window.dispatchEvent(new Event(CHANGED));
  window.scrollTo(0, 0);
}

export function openScreen(screen: Screen | null): void {
  if (current() === screen) return;
  window.history.pushState(null, "", window.location.pathname + (screen ? `?screen=${screen}` : ""));
  window.dispatchEvent(new Event(CHANGED));
  window.scrollTo(0, 0);
}

/** False when the page was opened from a link outside, where going back would leave the app. */
const hasPrevious = () => {
  const { navigation } = window as { navigation?: { canGoBack: boolean } };
  return navigation ? navigation.canGoBack : window.history.length > 1;
};

/** Back and home, always in reach at the bottom of the screen. `parent` is where Back goes when the app has no earlier screen. */
export function NavBar({ parent = "/" }: { parent?: string }) {
  const { t } = useLang();
  const router = useRouter();
  return (
    <nav className="bar" aria-label={t(T.navigation)}>
      <button type="button" data-nav="back" onClick={() => (hasPrevious() ? window.history.back() : router.replace(parent))}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M20 12H5m7-7-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" /></svg>
        {t(T.goBack)}
      </button>
      <Link href="/" className="button" data-nav="home">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 12 12 4l9 8M6 10v10h12V10" fill="none" stroke="currentColor" strokeWidth="3" /></svg>
        {t(T.myTickets)}
      </Link>
    </nav>
  );
}
