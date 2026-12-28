"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmForm } from "./confirm_form";
import { useLang } from "./lang";
import { NavBar, openScreen, useScreen } from "./nav";
import { Recover, ResultFault, SafeResult } from "./safe_result";
import { useToday } from "./use_today";
import type { Draft } from "../lib/app/draft";
import { deleteTicket, getTicket, saveTicket, type SavedTicket } from "../lib/app/store";
import { T } from "../lib/app/strings";
import { newTrace, reportFault } from "../lib/app/trace";
import { FaultTrace } from "./trace";

/** The result appears at once after Confirm. If it is not there by now, something went wrong. */
const RESULT_WAIT_MS = 2_000;

/** Confirm, then the result, for a ticket saved on this phone. If anything on it fails, Recalculate opens the saved ticket again. */
export const TicketScreen = ({ id }: { id: string }) => <Recover><Ticket id={id} /></Recover>;

function Ticket({ id }: { id: string }) {
  const { t } = useLang();
  const router = useRouter();
  const today = useToday();
  const [ticket, setTicket] = useState<SavedTicket | "loading" | "missing" | "failed">("loading");
  /** The result is this page's first screen; confirming and reading again have their own addresses. */
  const screen = useScreen();
  /** After Recalculate, the result is shown even if the address still says otherwise. */
  const [showAnyway, setShowAnyway] = useState(false);
  const editing = screen !== null && !showAnyway;
  /** From Confirm until the result, or its own error message, is on the screen. */
  const [waiting, setWaiting] = useState(false);
  const [missing, setMissing] = useState(false);
  const [trace, setTrace] = useState("");
  /** The result is the screen before this one, so Confirm goes back to it. */
  const fromResult = useRef(false);
  /** Only right after Confirm, so opening a saved ticket stays quiet. */
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    getTicket(id).then((found) => setTicket(found ?? "missing"), () => setTicket("failed"));
  }, [id]);

  useEffect(() => {
    if (editing) setJustConfirmed(false);
    else fromResult.current = false;
  }, [editing]);

  // A change of address always wins: it shows the screen it names.
  useEffect(() => {
    setShowAnyway(false);
    setMissing(false);
  }, [screen]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaiting(false);
      setMissing(true);
      const id = newTrace();
      setTrace(id);
      void reportFault({ trace: id, step: "rules", error: "result_missing" });
    }, RESULT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  const settled = useCallback(() => setWaiting(false), []);

  if (ticket === "loading" || today === null) return <main><p role="status">{t(T.loading)}</p></main>;
  if (typeof ticket === "string") {
    return <main><p>{t(ticket === "missing" ? T.ticketMissing : T.storageFailed)}</p>{ticket === "failed" && <FaultTrace step="store" error="storage_failed" />}<Link className="button" href="/">{t(T.myTickets)}</Link><NavBar /></main>;
  }

  const confirm = (draft: Draft, owner: string) => {
    const next = { ...ticket, draft, owner, confirmed: true };
    setSaveFailed(false);
    // The result does not wait for the phone's storage; only keeping it can fail.
    saveTicket(next).catch(() => setSaveFailed(true));
    setTicket(next);
    setJustConfirmed(true);
    setWaiting(true);
    if (fromResult.current) window.history.back();
    else openScreen(null);
    window.scrollTo(0, 0);
  };
  const remove = async () => {
    if (!window.confirm(t(T.deleteSure))) return;
    try {
      await deleteTicket(id);
      router.replace("/");
    } catch {
      setSaveFailed(true);
    }
  };

  if (missing) {
    const recalculate = () => { setMissing(false); setShowAnyway(true); setWaiting(true); openScreen(null); };
    return <main><ResultFault trace={trace} onRecalculate={recalculate} /><NavBar /></main>;
  }
  // No figure is worked out until the person has confirmed.
  if (!ticket.confirmed || editing) {
    return (
      <main>
        <ConfirmForm initial={ticket.draft} initialOwner={ticket.owner ?? ""} photos={ticket.photos} covered={ticket.covered} asOf={today} onConfirm={confirm} />
        <button type="button" className="quiet" onClick={remove}>{t(T.delete)}</button>
        <NavBar />
      </main>
    );
  }
  return (
    <main>
      {saveFailed && <><p role="alert" className="error">{t(T.storageFailed)}</p><FaultTrace step="store" error="storage_failed" /></>}
      {ticket.owner && <p><strong className="owner">{ticket.owner}</strong></p>}
      <SafeResult draft={ticket.draft} asOf={today} speak={justConfirmed} onSettled={settled} />
      <div className="buttons after">
        <button type="button" onClick={() => { setShowAnyway(false); fromResult.current = true; openScreen("check"); }}>{t(T.edit)}</button>
        <button type="button" className="quiet" onClick={remove}>{t(T.delete)}</button>
      </div>
      <NavBar />
    </main>
  );
}
