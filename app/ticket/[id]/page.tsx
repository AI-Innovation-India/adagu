"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmForm } from "../../../components/confirm_form";
import { useLang } from "../../../components/lang";
import { NavBar, openScreen, useScreen } from "../../../components/nav";
import { ResultView } from "../../../components/result_view";
import { useToday } from "../../../components/use_today";
import { confirmDraft, type Draft } from "../../../lib/app/draft";
import { resultFor } from "../../../lib/app/result";
import { deleteTicket, getTicket, saveTicket, type SavedTicket } from "../../../lib/app/store";
import { RULE_PROBLEM, T } from "../../../lib/app/strings";

export default function Ticket() {
  const { t } = useLang();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const today = useToday();
  const [ticket, setTicket] = useState<SavedTicket | "loading" | "missing" | "failed">("loading");
  /** The result is this page's first screen; confirming and reading again have their own addresses. */
  const editing = useScreen() !== null;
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

  if (ticket === "loading" || today === null) return <main><p role="status">{t(T.loading)}</p></main>;
  if (typeof ticket === "string") {
    return <main><p>{t(ticket === "missing" ? T.ticketMissing : T.storageFailed)}</p><Link className="button" href="/">{t(T.myTickets)}</Link><NavBar /></main>;
  }

  const confirm = async (draft: Draft, owner: string) => {
    const next = { ...ticket, draft, owner, confirmed: true };
    setSaveFailed(false);
    try {
      await saveTicket(next);
    } catch {
      setSaveFailed(true); // still show the result; only keeping it failed
    }
    setTicket(next);
    setJustConfirmed(true);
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

  // No figure is worked out until the person has confirmed.
  const checked = ticket.confirmed && !editing ? confirmDraft(ticket.draft, today) : null;
  if (!checked?.ok) {
    return (
      <main>
        <ConfirmForm initial={ticket.draft} initialOwner={ticket.owner ?? ""} photos={ticket.photos} asOf={today} onConfirm={confirm} />
        <button type="button" className="quiet" onClick={remove}>{t(T.delete)}</button>
        <NavBar />
      </main>
    );
  }
  const worked = resultFor(checked.facts, today);
  return (
    <main>
      {saveFailed && <p role="alert" className="error">{t(T.storageFailed)}</p>}
      {ticket.owner && <p><strong className="owner">{ticket.owner}</strong></p>}
      {worked.ok ? <ResultView result={worked.result} speak={justConfirmed} /> : <p role="alert" className="error">{t(RULE_PROBLEM[worked.problem])}</p>}
      <div className="buttons after">
        <button type="button" onClick={() => { fromResult.current = true; openScreen("check"); }}>{t(T.edit)}</button>
        <button type="button" className="quiet" onClick={remove}>{t(T.delete)}</button>
      </div>
      <NavBar />
    </main>
  );
}
