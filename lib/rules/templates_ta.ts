/**
 * Our own Tamil explanation for each case, used whenever the model's text fails a check.
 * Code fills in the placeholders. After changing a line run `npm run review:tamil`, which
 * rewrites docs/tamil_review.md.
 */
export type ExplainCase =
  | "ticket_open" | "ticket_close" | "ticket_last_day" | "ticket_past" | "letter_next" | "letter_next_no_saving" | "letter_top";

export type Placeholder =
  | "INTEREST" | "TOTAL" | "DEADLINE" | "DAYS_LEFT" | "STILL_REDEEMABLE" | "NEXT_DATE" | "PAY_BY" | "SAVE";

export interface TemplateLine {
  ta: string;
  /** For the reviewer. Not shown in the app. */
  meaning: string;
}

const INTEREST: TemplateLine = { ta: "இன்று வரை வட்டி {INTEREST}.", meaning: "Interest up to today is {INTEREST}." };
const TOTAL: TemplateLine = {
  ta: "அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது {TOTAL}.",
  meaning: "Principal and interest together, the total to pay is {TOTAL}.",
};
const NEXT: TemplateLine = { ta: "அடுத்த வட்டி விகிதம் {NEXT_DATE} அன்று தொடங்கும்.", meaning: "The next interest rate starts on {NEXT_DATE}." };

export const TEMPLATES: Record<ExplainCase, { when: string; lines: readonly TemplateLine[] }> = {
  ticket_open: {
    when: "Pawn ticket, more than 30 days left",
    lines: [
      INTEREST, TOTAL,
      { ta: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}.", meaning: "The last date to redeem the jewel is {DEADLINE}." },
      { ta: "அதற்கு இன்னும் {DAYS_LEFT} இருக்கிறது.", meaning: "There are still {DAYS_LEFT} until then." },
    ],
  },
  ticket_close: {
    when: "Pawn ticket, 1 to 30 days left",
    lines: [
      INTEREST, TOTAL,
      { ta: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; இன்னும் {DAYS_LEFT} மட்டுமே இருக்கிறது.", meaning: "The last date to redeem the jewel is {DEADLINE}; only {DAYS_LEFT} are left." },
      { ta: "அதற்குள் பணத்தைத் தயார் செய்து, கடைக்குப் போய் நகையை மீட்டுக்கொள்ளுங்கள்.", meaning: "Get the money ready before then, go to the shop and redeem your jewel." },
    ],
  },
  ticket_last_day: {
    when: "Pawn ticket, today is the last day",
    lines: [
      INTEREST, TOTAL,
      { ta: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; அது இன்றுதான்.", meaning: "The last date to redeem the jewel is {DEADLINE}; that is today." },
      { ta: "இன்றே கடைக்குப் போய் நகையை மீட்டுக்கொள்ளுங்கள்.", meaning: "Go to the shop today and redeem your jewel." },
    ],
  },
  ticket_past: {
    when: "Pawn ticket, past the redemption date",
    lines: [
      { ta: "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; அது முடிந்துவிட்டது.", meaning: "The last date to redeem the jewel was {DEADLINE}; it has passed." },
      { ta: "{STILL_REDEEMABLE}.", meaning: "Filled from the s.11(2) row of data/laws.json: even after that time, you can still redeem the article until it is actually sold." },
      INTEREST,
      { ta: "மொத்தம் கட்ட வேண்டியது {TOTAL}; நகை இருக்கிறதா என்று இன்றே கடையில் கேளுங்கள்.", meaning: "The total to pay is {TOTAL}; ask at the shop today whether the jewel is still there." },
    ],
  },
  letter_next: {
    when: "Gold loan letter, a dearer slab is ahead",
    lines: [
      INTEREST, TOTAL, NEXT,
      { ta: "அதற்குப் பதிலாக {PAY_BY} அன்று கட்டினால், வட்டியில் {SAVE} மிச்சமாகும்.", meaning: "If you pay on {PAY_BY} instead, you save {SAVE} in interest." },
    ],
  },
  letter_next_no_saving: { when: "Gold loan letter, a slab is ahead but it does not cost more", lines: [INTEREST, TOTAL, NEXT] },
  letter_top: {
    when: "Gold loan letter, already in the last slab",
    lines: [
      INTEREST, TOTAL,
      { ta: "கடிதத்தில் உள்ள கடைசி வட்டி விகிதம் இப்போது நடப்பில் உள்ளது.", meaning: "The last interest rate in the letter now applies." },
      { ta: "நாள் கூடக் கூட வட்டியும் கூடும்; முடிந்தவரை சீக்கிரம் கட்டுவது நல்லது.", meaning: "The interest grows with every day; it is better to pay as soon as you can." },
    ],
  },
};
