/**
 * The Tamil shown and spoken for each case. Also what /api/explain returns when a model's text fails a check.
 * Code fills in the placeholders. After changing a line run `npm run review:tamil`, which
 * rewrites docs/tamil_review.md.
 */
export type ExplainCase =
  | "ticket_open" | "ticket_close" | "ticket_last_day" | "ticket_past" | "letter_next" | "letter_next_new_days" | "letter_next_no_saving" | "letter_top" | "letter_unclear";

export type Placeholder =
  | "INTEREST" | "TOTAL" | "DEADLINE" | "DAYS_LEFT" | "STILL_REDEEMABLE" | "NEXT_SLAB_DATE" | "NEXT_RATE" | "PAY_BY" | "SAVE" | "PER_30_DAYS";

export interface TemplateLine {
  ta: string;
  /** For the reviewer. Not shown in the app. */
  meaning: string;
}

export const INTEREST: TemplateLine = { ta: "இன்று வரை வட்டி {INTEREST}.", meaning: "Interest up to today is {INTEREST}." };
export const TOTAL: TemplateLine = {
  ta: "அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது {TOTAL}.",
  meaning: "Principal and interest together, the total to pay is {TOTAL}.",
};

/** When the letter does not make clear which days a rate covers. No amount for a later day is shown with it. */
export const UNCLEAR = { ta: "இந்தக் கடிதத்தின் வட்டி விதி தெளிவாக இல்லை; கடன் கொடுத்தவரிடம் கேளுங்கள்.", en: "The interest rule in this letter is not clear; ask the lender." };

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
      { ta: "{STILL_REDEEMABLE}.", meaning: "Filled from the s.11(2) row of data/laws.json: even after that time, you can still redeem the article until it is actually sold at auction." },
      INTEREST,
      { ta: "மொத்தம் கட்ட வேண்டியது {TOTAL}; நகை இருக்கிறதா என்று இன்றே கடையில் கேளுங்கள்.", meaning: "The total to pay is {TOTAL}; ask at the shop today whether the jewel is still there." },
    ],
  },
  letter_next: {
    when: "Gold loan letter, a dearer slab is ahead and its rate covers the whole period",
    lines: [
      INTEREST, TOTAL,
      { ta: "{PAY_BY} அன்றே வட்டியைக் கட்டினால், {SAVE} மிச்சமாகும்.", meaning: "If you pay the interest on {PAY_BY} itself, you save {SAVE}." },
      { ta: "அதற்குப் பிறகு கட்டினால், கடன் எடுத்த நாளிலிருந்தே முழுக் காலத்துக்கும் {NEXT_RATE} வட்டி.", meaning: "If you pay after that, the interest is {NEXT_RATE} for the whole period, from the day you took the loan." },
    ],
  },
  letter_next_new_days: {
    when: "Gold loan letter, a dearer slab is ahead and its rate covers only the new days",
    lines: [INTEREST, TOTAL, { ta: "{NEXT_SLAB_DATE} முதல் வரும் நாட்களுக்கு மட்டும் {NEXT_RATE} வட்டி; அதற்கு முந்தைய நாட்களுக்குப் பழைய விகிதமே.", meaning: "Only the days from {NEXT_SLAB_DATE} on are at {NEXT_RATE}; the days before that stay at the old rate." }],
  },
  letter_next_no_saving: {
    when: "Gold loan letter, a slab is ahead but its rate is not higher",
    lines: [INTEREST, TOTAL, { ta: "அடுத்த வட்டி விகிதம் {NEXT_SLAB_DATE} அன்று தொடங்கும்.", meaning: "The next interest rate starts on {NEXT_SLAB_DATE}." }],
  },
  letter_unclear: {
    when: "Gold loan letter that does not make clear which days a rate covers",
    lines: [INTEREST, TOTAL, { ta: UNCLEAR.ta, meaning: UNCLEAR.en }],
  },
  letter_top: {
    when: "Gold loan letter, already in the last slab",
    lines: [
      INTEREST, TOTAL,
      { ta: "கடிதத்தில் உள்ள கடைசி வட்டி விகிதம் இப்போது நடப்பில் உள்ளது.", meaning: "The last interest rate in the letter now applies." },
      { ta: "நாள் கூடக் கூட வட்டியும் கூடும்; முடிந்தவரை சீக்கிரம் கட்டுவது நல்லது.", meaning: "The interest grows with every day; it is better to pay as soon as you can." },
    ],
  },
};

/**
 * What waiting costs, on each card of the home page. Shown in the chosen language, spoken in Tamil.
 * The hyphen before an ending is for reading only: fillIn drops it for the voice.
 */
export type StepCase = "pay_by" | "pay_today" | "per_month" | "before_deadline" | "after_deadline";
export const STEP_LINES: Record<StepCase, { when: string; ta: string; en: string }> = {
  pay_by: { when: "Home card, a dearer date is ahead", ta: "{PAY_BY}-க்குள் கட்டினால், {SAVE} மிச்சமாகும்.", en: "Pay by {PAY_BY} to save {SAVE}." },
  pay_today: { when: "Home card, it costs more from tomorrow", ta: "இன்றே கட்டினால், {SAVE} மிச்சமாகும்.", en: "Pay today to save {SAVE}." },
  per_month: { when: "Home card, interest grows daily (the amount is for 30 days)", ta: "காத்திருக்கும் ஒவ்வொரு மாதமும் {PER_30_DAYS} வட்டி கூடும்.", en: "{PER_30_DAYS} is added every month you wait." },
  // Rests on the s.12(1) row of data/laws.json, and is only used while that row is verified.
  before_deadline: { when: "Pawn ticket, 30 days or less left, in place of the line above", ta: "{DEADLINE}-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம்.", en: "Pay by {DEADLINE}. After that the shop may auction the jewel." },
  after_deadline: { when: "The same, in the summary, right after the last date has been said", ta: "அதன் பிறகு கடை நகையை ஏலம் விடலாம்.", en: "After that the shop may auction the jewel." },
};
