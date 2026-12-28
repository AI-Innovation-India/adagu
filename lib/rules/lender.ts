/**
 * Is a paper read as a pawn ticket really a loan from a bank or finance company? The Pawnbrokers Act rows,
 * and the last date that rests on them, are for a pawnbroker's ticket only.
 */
import { clean } from "./text";

/** "Bankers" is not here: many Tamil Nadu pawn shops are called that. */
const COMPANY = /(?<![a-z])(?:bank|finance|financial|financiers?|nbfc)(?![a-z])|fincorp|finserv|வங்கி(?!யாள|யர)|பேங்க்(?!கர)|ஃபைனான்ஸ|பைனான்ஸ|ஃபின்கார்ப்|பின்கார்ப்|நிதி\s*நிறுவன/u;
/** "Thiruvarul Finance & Pawn" is a pawn shop. */
const PAWNBROKER = /pawn|adagu|அடகு/u;
/** Words that a bank's own loan form prints beside its boxes, and a pawn ticket does not. */
const LOAN_FORM = /விண்ணப்ப|விநியோகிக்க|கடன்\s*கணக்கு|கடன்\s*ஒப்பந்த|\bapplica(?:nt|tion)\b|\bdisburs|\bsanction|\bloan\s*(?:account|a\/c|agreement)/u;

export function isCompanyLoan({ name, hasLicence, printed }: {
  name: string | null;
  /** A pawnbroker's licence number was confirmed. */
  hasLicence: boolean;
  /** The lines the details were read from. */
  printed: readonly (string | null)[];
}): boolean {
  const named = clean(name ?? "").toLowerCase();
  if (PAWNBROKER.test(named)) return false;
  return COMPANY.test(named) || (!hasLicence && LOAN_FORM.test(clean(printed.filter((p) => p !== null).join("\n")).toLowerCase()));
}

/** Said in place of the last date and every law row. The voice cannot read a slash. */
export const COMPANY_LOAN = {
  ta: "இது வங்கி/நிதி நிறுவன கடன். கடைசி தேதி மற்றும் விதிகள் உங்கள் கடன் ஒப்பந்தத்தில் உள்ளன.",
  en: "This is a bank or finance company loan. The last date and rules are in your loan agreement.",
};
export const COMPANY_LOAN_SPOKEN = COMPANY_LOAN.ta.replace("/", " அல்லது ");
