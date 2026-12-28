/**
 * Things worth pointing out on a pawn ticket. A flag's own text states only facts about this
 * ticket; what the law says comes from the law rows attached to it. Gold loan letters get none.
 */
import { formatRupees, isPrincipal, problem, type RuleResult } from "./interest";
import { LAWS, LEGAL_NOTICE, type LawRow } from "./laws";
import { redemption } from "./pawn";

export type FlagId = "paid_less_than_ticket" | "extra_charges" | "ticket_language" | "past_window";

/** Law rows for each flag. The first is the main one: without it the flag is not raised. */
export const FLAG_LAWS: Record<FlagId, readonly [string, ...string[]]> = {
  paid_less_than_ticket: ["act-7-2"],
  extra_charges: ["act-6-3", "act-6-2"],
  ticket_language: ["act-7-1"],
  // act-11-2 first: it says the article can still be redeemed until it is actually sold.
  past_window: ["act-11-2", "rule-12-7-v", "act-12-4"],
};

export interface Text {
  en: string;
  ta: string;
}

export interface Flag {
  id: FlagId;
  message: Text;
  laws: LawRow[];
}

export interface TicketFacts {
  kind: "pawn_ticket";
  principalPaise: number;
  pawnDate: string;
  asOf: string;
  /** Longer redemption period agreed with the shop, in months. */
  agreedMonths?: number | null;
  /** What the user says they were handed. Null if they did not answer. */
  receivedPaise: number | null;
  /** Total of the extra charges the user typed. */
  extraChargesPaise: number;
  /** The user's answers. Null if they did not answer. */
  hasTamil: boolean | null;
  hasEnglish: boolean | null;
  /** A bank or finance company loan: every flag rests on the Pawnbrokers Act, so it gets none. */
  company?: true;
}

export type DocumentFacts = TicketFacts | { kind: "gold_loan_letter" };

export interface Notes {
  flags: Flag[];
  /** Shown whenever a law row is shown. */
  legalNotice: Text | null;
  /** Where the figures come from, for a gold loan letter. */
  termsNote: Text | null;
}

export const LETTER_NOTE: Text = {
  en: "These figures use the terms printed on your letter.",
  ta: "இந்தத் தொகைகள் உங்கள் கடிதத்தில் அச்சிடப்பட்ட விதிமுறைகளின்படி கணக்கிடப்பட்டவை.",
};

const isAmount = (paise: number) => paise === 0 || isPrincipal(paise);

export function documentNotes(facts: DocumentFacts, laws: readonly LawRow[] = LAWS): RuleResult<Notes> {
  if (facts.kind === "gold_loan_letter") return { ok: true, flags: [], legalNotice: null, termsNote: LETTER_NOTE };
  const { principalPaise, receivedPaise, extraChargesPaise } = facts;
  if (!isPrincipal(principalPaise) || !isAmount(extraChargesPaise) || (receivedPaise !== null && !isAmount(receivedPaise))) {
    return problem("invalid_input");
  }
  if (facts.company) return { ok: true, flags: [], legalNotice: null, termsNote: null };
  const window = redemption(facts.pawnDate, facts.asOf, facts.agreedMonths);
  if (!window.ok) return window;

  const flags: Flag[] = [];
  const raise = (id: FlagId, message: Text) => {
    const rows = FLAG_LAWS[id].map((lawId) => laws.find((row) => row.id === lawId && row.verified));
    if (rows[0]) flags.push({ id, message, laws: rows.filter((row) => row !== undefined) });
  };

  if (receivedPaise !== null && receivedPaise < principalPaise) {
    const [got, written, gap] = [receivedPaise, principalPaise, principalPaise - receivedPaise].map(formatRupees);
    raise("paid_less_than_ticket", {
      en: `The ticket says ${written}, but you received ${got}. That is ${gap} less.`,
      ta: `சீட்டில் ${written} என்று உள்ளது; ஆனால் உங்களுக்குக் கிடைத்தது ${got}. ${gap} குறைவு.`,
    });
  }
  if (extraChargesPaise > 0) {
    const amount = formatRupees(extraChargesPaise);
    // Some charges are allowed, so this asks a question and does not call the charge wrong.
    raise("extra_charges", {
      en: `You were asked for ${amount} on top of the interest. Ask the shop what it is for and which rule allows it.`,
      ta: `வட்டிக்கு மேல் ${amount} கேட்கப்பட்டுள்ளது. அது எதற்காக, எந்த விதி அதை அனுமதிக்கிறது என்று கடையில் கேளுங்கள்.`,
    });
  }
  if (facts.hasTamil === false || facts.hasEnglish === false) {
    const neither = facts.hasTamil === false && facts.hasEnglish === false;
    raise("ticket_language", neither
      ? { en: "You said the ticket has no Tamil and no English.", ta: "சீட்டில் தமிழும் ஆங்கிலமும் இல்லை என்று சொன்னீர்கள்." }
      : facts.hasTamil === false
        ? { en: "You said the ticket has no Tamil.", ta: "சீட்டில் தமிழ் இல்லை என்று சொன்னீர்கள்." }
        : { en: "You said the ticket has no English.", ta: "சீட்டில் ஆங்கிலம் இல்லை என்று சொன்னீர்கள்." });
  }
  if (window.status === "PAST") {
    const days = -window.daysLeft;
    raise("past_window", {
      en: `The redemption date passed ${days} ${days === 1 ? "day" : "days"} ago. Ask the shop today whether the article is still there.`,
      ta: `மீட்கும் கடைசித் தேதி முடிந்து ${days} ${days === 1 ? "நாள்" : "நாட்கள்"} ஆகிறது. பொருள் இன்னும் கடையில் உள்ளதா என்று இன்றே கேளுங்கள்.`,
    });
  }
  return { ok: true, flags, legalNotice: flags.length > 0 ? LEGAL_NOTICE : null, termsNote: null };
}
