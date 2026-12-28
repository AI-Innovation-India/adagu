/**
 * Is a paper read as a pawn ticket really a loan from a bank or finance company? The Pawnbrokers Act rows,
 * and the last date that rests on them, are for a pawnbroker's ticket only.
 */
import { clean } from "./text";

/** "Bankers" is not here: many Tamil Nadu pawn shops are called that. */
const BANK = /(?<![a-z])bank(?![a-z])|வங்கி(?!யாள|யர)|பேங்க்(?!கர)/u;
/** A pawn shop can have one of these in its name too, so its paper is looked at as well. */
const FINANCE = /(?<![a-z])(?:finance|financial|financiers?|nbfc)(?![a-z])|fincorp|finserv|ஃபைனான்ஸ|பைனான்ஸ|ஃபின்கார்ப்|பின்கார்ப்|நிதி\s*நிறுவன/u;
/** "Thiruvarul Finance & Pawn" is a pawn shop. */
const PAWN_NAME = /pawn|adagu|அடகு/u;
const PAWN_WORDS = /அடகு|pawn\s*-?\s*(?:ticket|broker)/u;

/** A bank by its name, or a finance company by its name when nothing on the paper is a pawnbroker's. */
export function isCompanyLoan({ name, hasLicence, printed }: {
  name: string | null;
  /** A pawnbroker's licence number was confirmed. */
  hasLicence: boolean;
  /** The lines the details were read from. The rest of the paper is not kept. */
  printed: readonly (string | null)[];
}): boolean {
  const named = clean(name ?? "").toLowerCase();
  if (PAWN_NAME.test(named)) return false;
  if (BANK.test(named)) return true;
  if (hasLicence || printed.some((line) => PAWN_WORDS.test(clean(line ?? "").toLowerCase()))) return false;
  return FINANCE.test(named);
}

/** Said in place of the last date and every law row. The voice cannot read a slash. */
export const COMPANY_LOAN = {
  ta: "இது வங்கி/நிதி நிறுவன கடன். கடைசி தேதி மற்றும் விதிகள் உங்கள் கடன் ஒப்பந்தத்தில் உள்ளன.",
  en: "This is a bank or finance company loan. The last date and rules are in your loan agreement.",
};
export const COMPANY_LOAN_SPOKEN = COMPANY_LOAN.ta.replace("/", " அல்லது ");
