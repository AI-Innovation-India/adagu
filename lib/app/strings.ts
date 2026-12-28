/** Every fixed word on screen, Tamil and English side by side. Legal wording is not here: see data/laws.json. */
import type { DocumentKind } from "../documents/schemas";
import type { Text } from "../rules/flags";
import type { RuleProblem } from "../rules/interest";
import type { RateUnit } from "../rules/normalise";
import type { Convention } from "../rules/pawn";
import type { AskProblem } from "./ask";
import type { Issue } from "./draft";
import type { ReadProblem, Step } from "./photo";

export type Lang = "ta" | "en";

export const KIND: Record<DocumentKind, Text> = {
  pawn_ticket: { ta: "அடகுச் சீட்டு", en: "Pawn ticket" },
  gold_loan_letter: { ta: "நகைக்கடன் கடிதம்", en: "Gold loan letter" },
};
export const KIND_HINT: Record<DocumentKind, Text> = {
  pawn_ticket: { ta: "அடகுக் கடை தந்தது", en: "From a pawn shop" },
  gold_loan_letter: { ta: "ஃபைனான்ஸ் கம்பெனி தந்தது", en: "From a finance company" },
};

export const FIELD: Record<string, Text> = {
  shop: { ta: "கடையின் பெயர்", en: "Shop name" },
  licence_no: { ta: "உரிம எண்", en: "Licence number" },
  ticket_no: { ta: "சீட்டு எண்", en: "Ticket number" },
  pawn_date: { ta: "அடகு வைத்த தேதி", en: "Pawn date" },
  principal: { ta: "கடன் தொகை (அசல்)", en: "Loan amount (principal)" },
  rate_number: { ta: "வட்டி விகிதம் (%)", en: "Interest rate (%)" },
  rate_unit: { ta: "இந்த வட்டி எதற்கு?", en: "Rate is for" },
  interest_rule: { ta: "வட்டி கணக்கிடும் முறை", en: "How interest is counted" },
  lender: { ta: "நிறுவனத்தின் பெயர்", en: "Company name" },
  loan_no: { ta: "கடன் எண்", en: "Loan number" },
  loan_date: { ta: "கடன் வாங்கிய தேதி", en: "Loan date" },
  processing_fee: { ta: "செயலாக்கக் கட்டணம்", en: "Processing charge" },
  description: { ta: "பொருள்", en: "Item" },
  gross_weight: { ta: "மொத்த எடை", en: "Gross weight" },
  net_weight: { ta: "நிகர எடை", en: "Net weight" },
  period: { ta: "கடன் காலம் (இருந்தால்)", en: "Period of the loan (if printed)" },
  gold_price_clause: { ta: "தங்க விலை குறைந்தால் என்ன என்ற விதி (இருந்தால்)", en: "What it says if the gold price falls (if printed)" },
  slab_rule: { ta: "வட்டி விகிதம் எந்த நாட்களுக்கு என்ற விதி (இருந்தால்)", en: "Which days a rate covers (if printed)" },
  default_clause: { ta: "கடன் கட்டாவிட்டால் என்ன என்ற விதி (இருந்தால்)", en: "What it says if the loan is not paid (if printed)" },
  day_limit: { ta: "எத்தனை நாளுக்குள்", en: "Paid within" },
};

export const UNIT: Record<RateUnit, Text> = {
  per_month: { ta: "மாதத்துக்கு", en: "Per month" },
  per_annum: { ta: "ஆண்டுக்கு", en: "Per year" },
};

export const CONVENTION: Record<Convention, Text> = {
  month_part_full: { ta: "மாதக் கணக்கு. சில நாள் கூடினாலும் முழு மாத வட்டி.", en: "By the month. Any extra days count as a full month." },
  month_half_15: { ta: "மாதக் கணக்கு. கூடுதல் நாள் 15 வரை அரை மாதம்; அதற்கு மேல் முழு மாதம்.", en: "By the month. Up to 15 extra days count as half a month, more as a full month." },
  annual_daily_365: { ta: "நாள் கணக்கு. ஆண்டுக்கு 365 நாள்.", en: "By the day, with 365 days in a year." },
  monthly_daily_30: { ta: "நாள் கணக்கு. மாதத்துக்கு 30 நாள்.", en: "By the day, with 30 days in a month." },
};

export const ISSUE: Record<Issue, Text> = {
  missing: { ta: "இதை நிரப்பவும்.", en: "Fill this in." },
  unreadable: { ta: "இது புரியவில்லை. சீட்டைப் பார்த்து மீண்டும் எழுதவும்.", en: "This is not clear. Check the paper and type it again." },
  after_today: { ta: "இந்தத் தேதி இன்னும் வரவில்லை. நாள்/மாதம்/ஆண்டு சரிபார்க்கவும்.", en: "This date is after today. Check the day, month and year." },
  bad_amount: { ta: "இந்த எண்ணைச் சரிபார்க்கவும்.", en: "Check this number." },
  fee_too_big: { ta: "கட்டணம் கடன் தொகையை விட அதிகமாக உள்ளது.", en: "The charge is more than the loan amount." },
  no_rows: { ta: "கிடைக்கவில்லை. ஒரு வரியாவது சேர்க்கவும்.", en: "Not found. Add at least one row." },
  slab_order: { ta: "நாட்களைச் சிறியதிலிருந்து பெரியதாக வரிசைப்படுத்தவும். “மேல்” என்ற வரி கடைசியில் வரவேண்டும்.", en: "Put the day limits in order, smallest first. The “above” row goes last." },
  agreed_too_short: { ta: "12 மாதத்துக்கு மேல், 120 மாதம் வரை எழுதவும். இல்லையென்றால் காலியாக விடவும்.", en: "Enter more than 12 months, up to 120. Otherwise leave it empty." },
  wrong_type: { ta: "இது வேறு வகை ஆவணம் போல் தெரிகிறது.", en: "This looks like the other type of document." },
};

const TOO_MANY: Text = { ta: "சிறிது நேரத்தில் பல முறை கேட்டுவிட்டீர்கள். ஒரு நிமிடம் கழித்து மீண்டும் முயற்சி செய்யவும்.", en: "Too many tries in a short time. Wait a minute and try again." };
const LIVE_OFF: Text = { ta: "புதிய சீட்டுகளைப் படிப்பது இப்போது நிறுத்தி வைக்கப்பட்டுள்ளது. மாதிரிச் சீட்டுகளைப் பார்க்கலாம்.", en: "Reading new tickets is switched off for now. You can still try the samples." };

/** What is happening while a photo is read, in order. */
export const STEP: Record<Step, Text> = {
  uploading: { ta: "படம் அனுப்பப்படுகிறது…", en: "Uploading the photo…" },
  reading: { ta: "படிக்கிறது…", en: "Reading…" },
  almost: { ta: "கிட்டத்தட்ட முடிந்தது…", en: "Almost done…" },
};

export const READ_PROBLEM: Record<ReadProblem, Text> = {
  photo_unreadable: { ta: "இந்தப் படத்தைத் திறக்க முடியவில்லை. JPG அல்லது PNG படம் ஒன்றைத் தேர்ந்தெடுக்கவும்.", en: "This photo could not be opened. Choose a JPG or PNG photo." },
  read_failed: { ta: "சீட்டைப் படிக்க முடியவில்லை. உங்கள் படம் அப்படியே உள்ளது; மீண்டும் முயற்சி செய்யவும்.", en: "The document could not be read. Your photo is still here, so you can try again." },
  offline: { ta: "இணைய இணைப்பு கிடைக்கவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சி செய்யவும்.", en: "No connection. Check your internet and try again." },
  no_reply: { ta: "பல முறை முயன்றும் பதில் வரவில்லை. உங்கள் படம் அப்படியே உள்ளது; இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சி செய்யவும்.", en: "No reply after several tries. Your photo is still here. Check your internet and try again." },
  nothing_found: { ta: "படத்தில் எந்த விவரமும் கிடைக்கவில்லை. நல்ல வெளிச்சத்தில், முழுச் சீட்டும் தெரியும்படி படம் எடுக்கவும்.", en: "No details were found in the photo. Take it again in good light with the whole paper in view." },
  too_many: TOO_MANY,
  live_off: LIVE_OFF,
  daily_cap: { ta: "இன்று படிக்கக்கூடிய சீட்டுகளின் எண்ணிக்கை முடிந்துவிட்டது. நாளை மீண்டும் வாருங்கள். இப்போது மாதிரிச் சீட்டுகளைப் பார்க்கலாம்.", en: "Today's free readings are all used up. Please come back tomorrow. You can try the samples now." },
};

export const RULE_PROBLEM: Record<RuleProblem, Text> = {
  needs_convention: ISSUE.missing,
  as_of_before_start: ISSUE.after_today,
  past_last_slab: { ta: "கடிதத்தில் உள்ள கடைசி நாள் வரம்பு முடிந்துவிட்டது. அதற்குப் பிந்தைய வட்டி கடிதத்தில் இல்லாததால் கணக்கிட முடியவில்லை. நிறுவனத்தைக் கேளுங்கள்.", en: "The last day limit on the letter has passed, and the rate after it is not in the details. Ask the company, or check the rows." },
  invalid_input: { ta: "இந்த விவரங்களை வைத்துக் கணக்கிட முடியவில்லை. விவரங்களைச் சரிபார்க்கவும்.", en: "These details cannot be worked out. Check them again." },
};

/** Shown when a reading looks like this type but was read as the other. */
export const LOOKS_LIKE: Record<DocumentKind, { ask: Text; button: Text }> = {
  gold_loan_letter: {
    ask: { ta: "இது நகைக்கடன் கடிதம் போல் தெரிகிறது. கடிதமாக மீண்டும் படிக்கவா?", en: "This looks like a gold loan letter. Read it again as a letter?" },
    button: { ta: "கடிதமாகப் படி", en: "Read as a letter" },
  },
  pawn_ticket: {
    ask: { ta: "இது அடகுச் சீட்டு போல் தெரிகிறது. சீட்டாக மீண்டும் படிக்கவா?", en: "This looks like a pawn ticket. Read it again as a ticket?" },
    button: { ta: "சீட்டாகப் படி", en: "Read as a ticket" },
  },
};

export const READ_BUTTON: Record<DocumentKind, Text> = {
  pawn_ticket: { ta: "சீட்டைப் படி", en: "Read the ticket" },
  gold_loan_letter: { ta: "கடிதத்தைப் படி", en: "Read the letter" },
};
/** How an answer starts when the question names a relative. Always Tamil, like the answer. */
export const ON_SCREEN: Record<DocumentKind, string> = {
  pawn_ticket: "இந்தத் திரையில் உள்ள சீட்டின்படி",
  gold_loan_letter: "இந்தத் திரையில் உள்ள கடிதத்தின்படி",
};
/** The same, when only the law answers: the law is not something the ticket says. */
export const ON_SCREEN_LAW = "இந்தத் திரையில் உள்ள சீட்டுக்கு";
export const NOT_TOLD: Record<DocumentKind, Text> = {
  pawn_ticket: { ta: "இந்தச் சீட்டு அதைச் சொல்லவில்லை.", en: "This ticket doesn't tell me that." },
  gold_loan_letter: { ta: "இந்தக் கடிதம் அதைச் சொல்லவில்லை.", en: "This letter doesn't tell me that." },
};
export const ASK_PROBLEM: Record<AskProblem, Text> = {
  mic_blocked: { ta: "மைக்கைப் பயன்படுத்த அனுமதி இல்லை. உலாவி அமைப்பில் மைக்கை அனுமதிக்கவும், அல்லது கேள்வியை எழுதவும்.", en: "The microphone is blocked. Allow it in the browser settings, or type your question." },
  mic_failed: { ta: "மைக்கைத் திறக்க முடியவில்லை. கேள்வியை எழுதிக் கேட்கலாம்.", en: "The microphone could not be opened. You can type your question." },
  nothing_heard: { ta: "எதுவும் கேட்கவில்லை. ஃபோனுக்கு அருகில் மீண்டும் பேசுங்கள்.", en: "Nothing was heard. Speak again, close to the phone." },
  listen_failed: { ta: "உங்கள் பேச்சைப் புரிந்துகொள்ள முடியவில்லை. மீண்டும் முயற்சி செய்யவும், அல்லது கேள்வியை எழுதவும்.", en: "Your voice could not be turned into text. Try again, or type your question." },
  ask_failed: { ta: "இப்போது பதில் சொல்ல முடியவில்லை. சிறிது நேரம் கழித்து மீண்டும் கேளுங்கள்.", en: "The question could not be answered right now. Try again in a moment." },
  translate_failed: { ta: "இப்போது மொழிபெயர்க்க முடியவில்லை. அச்சிட்ட வாக்கியம் மேலே உள்ளது.", en: "It could not be translated right now. The printed sentence is above." },
  too_many: TOO_MANY,
  daily_cap: { ta: "இன்று கேட்கக்கூடிய கேள்விகளின் எண்ணிக்கை முடிந்துவிட்டது. நாளை மீண்டும் வாருங்கள். இந்தத் திரையில் உள்ள கணக்கு சரியானதே.", en: "Today's free questions are all used up. Please come back tomorrow. The figures on this screen are still right." },
};

export const T = {
  askTitle: { ta: "கேள்வி கேளுங்கள்", en: "Ask a question" },
  askSpeak: { ta: "பேசிக் கேளுங்கள்", en: "Ask by voice" },
  askStop: { ta: "பேசி முடித்தேன்", en: "I'm done" },
  askSeconds: { ta: "கேட்கிறேன்… {n} / {most} நொடி", en: "Listening… {n} of {most} seconds" },
  askStarting: { ta: "மைக் திறக்கிறது…", en: "Opening the microphone…" },
  askHearing: { ta: "உங்கள் கேள்வியைப் புரிந்துகொள்கிறேன்…", en: "Working out what you said…" },
  askThinking: { ta: "பதில் தேடுகிறேன்…", en: "Finding the answer…" },
  askOrType: { ta: "அல்லது எழுதிக் கேளுங்கள்", en: "Or type your question" },
  askType: { ta: "உங்கள் கேள்வி", en: "Your question" },
  askWait: { ta: "அடுத்த கேள்விக்கு இன்னும் {n} நொடி.", en: "You can ask again in {n} seconds." },
  askReady: { ta: "இப்போது கேட்கலாம்.", en: "You can ask now." },
  askExample: { ta: "இன்று மொத்தம் எவ்வளவு?", en: "How much is it today?" },
  askSend: { ta: "கேள்", en: "Ask" },
  askYou: { ta: "உங்கள் கேள்வி", en: "You asked" },
  askCan: { ta: "வட்டி, மொத்தத் தொகை, தேதிகள் பற்றிக் கேட்கலாம்.", en: "You can ask about the interest, the total and the dates." },
  askSaved: { ta: "சேமித்த எடுத்துக்காட்டுகள். நேரலை அல்ல.", en: "Saved examples. Not live." },
  askSavedHint: { ta: "இந்தக் கேள்விகளுக்கு Adagu முன்பே தந்த பதில்கள். ஒரு கேள்வியைத் தொட்டுப் பாருங்கள்.", en: "Adagu answered these earlier. Tap a question to see its answer." },
  askLive: { ta: "நேரலை: உங்கள் கேள்வியை எழுதுங்கள்", en: "Live: type your own question" },
  askPrivacySample: { ta: "உங்கள் கேள்வியும் இந்த மாதிரியின் தொகைகளும் தேதிகளும் Sarvam AI-க்கு அனுப்பப்படும். எங்கள் சர்வர் கேள்வியைச் சேமிக்காது; பதிலின் ஒலியை மட்டும் 10 நிமிடம் வைத்திருக்கும். பெயர்களை எழுத வேண்டாம்.", en: "Your question and this sample's amounts and dates are sent to Sarvam AI. Our server doesn't store your question; it keeps only the spoken answer, for 10 minutes. Don't type anyone's name." },
  askPrivacy: { ta: "உங்கள் குரல், கேள்வி, இந்தத் தொகைகள், தேதிகள் Sarvam AI-க்கு அனுப்பப்படும். எங்கள் சர்வர் உங்கள் குரலையும் கேள்வியையும் சேமிக்காது; பதிலின் ஒலியை மட்டும் 10 நிமிடம் வைத்திருக்கும். பெயர்களைச் சொல்ல வேண்டாம்.", en: "Your voice, your question and these amounts and dates are sent to Sarvam AI. Our server doesn't store your voice or question; it keeps only the spoken answer, for 10 minutes. Don't say anyone's name." },
  myTickets: { ta: "என் சீட்டுகள்", en: "My tickets" },
  newTicket: { ta: "சீட்டைப் படம் எடு", en: "Scan a ticket" },
  trySample: { ta: "மாதிரிச் சீட்டைப் பாருங்கள்", en: "Try a sample" },
  demoNote: { ta: "கற்பனைச் சீட்டுகள். {date} நிலவரப்படி.", en: "Made-up documents, as of {date}." },
  chooseSample: { ta: "ஒரு மாதிரியைத் தேர்ந்தெடுங்கள்", en: "Choose a sample" },
  seeAllSamples: { ta: "எல்லா மாதிரிகளின் கணக்கையும் பார்", en: "See the results for all 8" },
  allSamples: { ta: "ஒரு குடும்பத்தின் சீட்டுகள்", en: "One family's tickets" },
  seeRead: { ta: "படித்த விவரங்களைப் பார்", en: "See what was read" },
  otherSample: { ta: "வேறு மாதிரி", en: "Other samples" },
  demoNoVoice: { ta: "மாதிரியில் விவரங்களை மாற்றினால், அதற்குக் குரல் கிடையாது. மேலே உள்ளதைப் படிக்கலாம்.", en: "The sample has no saved voice for changed details. You can read the text above." },
  liveOff: LIVE_OFF,
  tooMany: TOO_MANY,
  voiceCap: { ta: "இன்றைய குரல் சேவையின் அளவு முடிந்துவிட்டது. இந்தத் திரையில் உள்ள கணக்கு சரியானதே. மாதிரிச் சீட்டுகளில் குரலைக் கேட்கலாம்.", en: "Today's free voice is all used up. The figures on this screen are still right. You can hear the voice in the samples." },
  privacy: { ta: "படங்களை Sarvam AI படிக்கும்.", en: "Photos are read by Sarvam AI." },
  beforePhoto: { ta: "படம் எடுக்கும் முன்", en: "Before you take the photo" },
  photoKept: { ta: "படத்தை Sarvam AI படிக்கும். அது படத்தை 45 நாட்கள் வரை வைத்திருக்கும்.", en: "Sarvam AI reads the photo and keeps it for up to 45 days." },
  nothingKept: { ta: "எங்கள் சர்வர் படங்களையும் சீட்டுகளையும் சேமிக்காது. Adagu பேசும் பதிலின் ஒலியை மட்டும் 10 நிமிடம் வைத்திருக்கும்.", en: "Our server stores no photos or tickets. It keeps only the spoken answer, for 10 minutes." },
  coverName: { ta: "படம் எடுக்கும் முன் உங்கள் பெயரையும் முகவரியையும் மறைத்துக்கொள்ளலாம். Adagu-வுக்கு அவை தேவையில்லை.", en: "You can cover your name and address before taking the photo. Adagu doesn't need them." },
  voiceSent: { ta: "குரலுக்குத் தொகைகளும் தேதிகளும் மட்டும் Sarvam AI-க்கு அனுப்பப்படும்.", en: "For the voice, only amounts and dates are sent to Sarvam AI." },
  resultFault: { ta: "கணக்கைக் காட்ட முடியவில்லை. உங்கள் விவரங்கள் இன்னும் இருக்கின்றன. “மீண்டும் கணக்கிடு” பொத்தானை அழுத்துங்கள்.", en: "The result could not be shown. Your details are still here. Press Recalculate." },
  recalculate: { ta: "மீண்டும் கணக்கிடு", en: "Recalculate" },
  storageFailed: { ta: "இந்த உலாவியில் சீட்டைச் சேமிக்க முடியவில்லை. Private / Incognito முறையில் இருந்தால் சாதாரண முறையில் திறக்கவும்.", en: "This browser could not save or open your tickets. If you are in a private window, use a normal one." },
  toConfirm: { ta: "விவரங்களைச் சரிபார்க்க வேண்டும்", en: "Details still to be checked" },
  whichPaper: { ta: "உங்களிடம் எது உள்ளது?", en: "Which paper do you have?" },
  front: { ta: "முன்பக்கம்", en: "Front" },
  back: { ta: "பின்பக்கம் (இருந்தால்)", en: "Back (if you have it)" },
  letterPage: { ta: "வட்டி அட்டவணை உள்ள பக்கம்", en: "The page with the interest table" },
  backHint: { ta: "வட்டி கணக்கிடும் முறை பெரும்பாலும் பின்பக்கத்தில் இருக்கும்.", en: "The way interest is counted is often on the back." },
  cover: { ta: "தனிப்பட்ட விவரங்களை மறை", en: "Cover personal details" },
  coverHint: { ta: "பெயர், முகவரி, போன், ஆதார், கணக்கு எண், கையெழுத்து, புகைப்படம். தொகை, தேதி, வட்டியை மறைக்க வேண்டாம்.", en: "Name, address, phone, Aadhaar, account number, signature, photo. Don't cover the amount, date or rate." },
  coverDrag: { ta: "மறைக்க வேண்டிய இடத்தின் மேல் விரலை இழுக்கவும்.", en: "Drag your finger over what you want to cover." },
  coverAdjust: { ta: "நகர்த்த, பெட்டியின் நடுவில் இழுக்கவும். அளவை மாற்ற, மூலையில் உள்ள வட்டத்தை இழுக்கவும்.", en: "Drag the middle of a box to move it. Drag the circle at its corner to change its size." },
  coverUndo: { ta: "செயல்தவிர்", en: "Undo" },
  coverDone: { ta: "முடிந்தது", en: "Done" },
  coverSkip: { ta: "தவிர்", en: "Skip" },
  coverCount: { ta: "மறைத்த இடங்கள்: {n}", en: "Boxes: {n}" },
  coverFailed: { ta: "படத்தில் மறைக்க முடியவில்லை. எதுவும் அனுப்பப்படவில்லை. மீண்டும் முயலுங்கள்.", en: "The photo could not be covered. Nothing was sent. Please try again." },
  coverCheck: { ta: "தொகை, தேதி அல்லது வட்டி கிடைக்கவில்லை. படத்தில் அதை மறைத்துவிட்டீர்களா என்று பாருங்கள். மறைத்திருந்தால், புதிய படம் எடுங்கள்.", en: "The amount, date or rate was not found. Check that you didn't cover it in the photo. If you did, take a new photo." },
  camera: { ta: "படம் எடு", en: "Take photo" },
  gallery: { ta: "ஃபோனிலிருந்து தேர்ந்தெடு", en: "Choose a photo" },
  remove: { ta: "நீக்கு", en: "Remove" },
  readingHint: { ta: "பொதுவாக 10 முதல் 20 நொடி ஆகும். இந்தத் திரையை மூட வேண்டாம்.", en: "This usually takes 10 to 20 seconds. Keep this screen open." },
  retrying: { ta: "பதில் வரத் தாமதமாகிறது. மீண்டும் முயற்சிக்கிறோம்…", en: "The reply is taking too long. Trying again…" },
  seconds: { ta: "நொடி", en: "seconds" },
  changePhoto: { ta: "படத்தை மாற்று", en: "Change the photo" },
  goBack: { ta: "பின் செல்", en: "Back" },
  navigation: { ta: "வழிசெலுத்தல்", en: "Navigation" },
  cancel: { ta: "நிறுத்து", en: "Cancel" },
  retry: { ta: "மீண்டும் முயற்சி செய்", en: "Try again" },
  checkTitle: { ta: "இது சரியா?", en: "Is this right?" },
  checkIntro: { ta: "உங்கள் சீட்டுடன் ஒப்பிட்டுப் பாருங்கள். தவறு இருந்தால் திருத்துங்கள்.", en: "Compare each line with your paper. Correct anything that is wrong." },
  paperType: { ta: "ஆவணத்தின் வகை", en: "Type of document" },
  typeChanged: { ta: "வகையை மாற்றியுள்ளீர்கள். கிடைக்காத விவரங்களை நிரப்பவும், அல்லது படத்தை மீண்டும் படிக்கச் செய்யவும்.", en: "You changed the type. Fill in what is missing, or read the photo again." },
  readBoth: { ta: "இரண்டு வகையாகவும் படித்துப் பார்த்தோம். இந்த வகைதான் பொருந்துகிறது. ஒவ்வொரு வரியையும் உங்கள் காகிதத்துடன் ஒப்பிடுங்கள்.", en: "We read it as both types, and this one fits better. Compare every line with your paper." },
  readAgain: { ta: "படத்தை மீண்டும் படி", en: "Read the photo again" },
  printed: { ta: "படித்த வரி", en: "Read from" },
  noSource: { ta: "படித்த வரி கிடைக்கவில்லை", en: "The line it came from was not returned" },
  notFound: { ta: "கிடைக்கவில்லை / not found", en: "கிடைக்கவில்லை / not found" },
  notMatched: { ta: "படித்த வரியைப் பார்த்துத் தேர்ந்தெடுக்கவும்", en: "Choose one, using the line that was read" },
  notPrinted: { ta: "சீட்டில் இது இல்லை", en: "Not on the paper" },
  choose: { ta: "தேர்ந்தெடுக்கவும்", en: "Choose" },
  items: { ta: "அடகு வைத்த பொருட்கள்", en: "Pledged items" },
  slabs: { ta: "வட்டி அட்டவணை", en: "Interest table" },
  row: { ta: "வரி", en: "Row" },
  noItems: { ta: "பொருட்கள் எதுவும் படிக்கப்படவில்லை. சேர்க்காமலும் உறுதி செய்யலாம்.", en: "No items were read. You can confirm without adding any." },
  addRow: { ta: "வரி சேர்", en: "Add a row" },
  within: { ta: "{n} நாள் வரை", en: "Up to {n} days" },
  after: { ta: "அதற்குப் பிறகு", en: "After that" },
  optional: { ta: "விருப்பம் இருந்தால் சொல்லுங்கள்", en: "Optional questions" },
  optionalHint: { ta: "தெரியாவிட்டால் காலியாக விடலாம்.", en: "Leave these empty if you are not sure." },
  agreed: { ta: "ஒப்புக்கொண்ட மீட்புக் காலம் (மாதங்கள்)", en: "Agreed redemption period (months)" },
  agreedHint: { ta: "ஓராண்டுக்கு மேல் கால அவகாசம் தர கடை ஒப்புக்கொண்டிருந்தால் மட்டும்.", en: "Only if the shop agreed to give you more than one year." },
  received: { ta: "கையில் கிடைத்த தொகை", en: "Amount you were handed" },
  extra: { ta: "வட்டி தவிர கேட்ட கூடுதல் கட்டணம்", en: "Extra charges, apart from interest" },
  hasTamil: { ta: "சீட்டில் தமிழ் உள்ளதா?", en: "Is there Tamil on the ticket?" },
  hasEnglish: { ta: "சீட்டில் ஆங்கிலம் உள்ளதா?", en: "Is there English on the ticket?" },
  yes: { ta: "ஆம்", en: "Yes" },
  no: { ta: "இல்லை", en: "No" },
  unsure: { ta: "தெரியாது", en: "Not sure" },
  fixFirst: { ta: "இன்னும் {n} இடங்களைச் சரிசெய்ய வேண்டும்.", en: "{n} to fix before you go on." },
  confirm: { ta: "சரி, கணக்கிடு", en: "Confirm" },
  asOf: { ta: "{date} நிலவரப்படி", en: "As of {date}" },
  interestToday: { ta: "இன்று வரை வட்டி", en: "Interest owed today" },
  total: { ta: "மொத்தம் கட்ட வேண்டியது", en: "Total to pay" },
  principalPlus: { ta: "அசல் {p} + வட்டி {i}", en: "Principal {p} + interest {i}" },
  daysSoFar: { ta: "{n} நாட்கள் ஆகின்றன", en: "{n} days so far" },
  daysAt: { ta: "{n} நாட்கள்: {rate}", en: "{n} days at {rate}" },
  /** Only when the letter does not make clear which days a rate covers. */
  allAtOneRate: { ta: "எல்லா நாட்களையும் இந்த ஒரே விகிதத்தில் கணக்கிட்டுள்ளோம்; கடன் கொடுத்தவரின் கணக்கு வேறாக இருக்கலாம்.", en: "All the days are counted at this one rate. The lender's figure may be different." },
  monthsCharged: { ta: "{n} மாத வட்டி", en: "{n} months charged" },
  deadline: { ta: "மீட்கக் கடைசித் தேதி", en: "Redeem by" },
  maturity: { ta: "கடன் காலம் முடியும் தேதி", en: "Loan period ends" },
  maturityFrom: { ta: "கடிதத்தில் உள்ள கடன் காலம்: {period}", en: "Period on the letter: {period}" },
  months: { ta: "{n} மாதம்", en: "{n} months" },
  days: { ta: "{n} நாட்கள்", en: "{n} days" },
  daysLeft: { ta: "இன்னும் {n} நாள்", en: "{n} days left" },
  lastDay: { ta: "இன்றே கடைசி நாள்", en: "Today is the last day" },
  daysPast: { ta: "{n} நாள் கடந்துவிட்டது", en: "{n} days ago" },
  byAgreement: { ta: "நீங்கள் எழுதிய {n} மாத ஒப்பந்தக் காலத்தின்படி.", en: "Uses the agreed period of {n} months that you entered." },
  nextSlab: { ta: "அடுத்த வட்டி விகிதம் தொடங்கும் தேதி", en: "Next interest slab starts" },
  startsIn: { ta: "இன்னும் {n} நாளில்", en: "In {n} days" },
  startsTomorrow: { ta: "நாளை", en: "Tomorrow" },
  saveTitle: { ta: "முன்கூட்டியே கட்டினால் மிச்சம்", en: "You save by paying before then" },
  payBy: { ta: "{date} அன்று கட்டினால் வட்டி", en: "Interest if you pay on {date}" },
  payFrom: { ta: "{date} அன்று கட்டினால் வட்டி", en: "Interest if you pay on {date}" },
  addedPer30: { ta: "காத்திருந்தால் 30 நாளுக்குக் கூடும் வட்டி", en: "Interest added for every 30 days you wait" },
  addedPerDay: { ta: "ஒரு நாளுக்கு {amount}", en: "{amount} a day" },
  per30: { ta: "ஒரு மாதம் = 30 நாள்", en: "Counting a month as 30 days" },
  owner: { ta: "இது யாருடையது? (விருப்பம்)", en: "Whose is it? (optional)" },
  ownerHint: { ta: "உதாரணம்: அம்மா. இது இந்த ஃபோனில் மட்டுமே இருக்கும்.", en: "For example, Amma. This stays on this phone." },
  lastSlab: { ta: "நீங்கள் கடைசி வட்டி விகிதத்தில் உள்ளீர்கள். இதற்கு மேல் விகிதம் மாறாது என்று கடிதம் காட்டுகிறது.", en: "You are on the last rate in the letter's table. No later slab is listed." },
  thingsToKnow: { ta: "கவனிக்க வேண்டியவை", en: "Things to know" },
  lawSource: { ta: "சட்டத்தின் மூலம்", en: "Source" },
  explain: { ta: "சுருக்கமாகச் சொன்னால்", en: "In short, in Tamil" },
  /** Above a summary in another language. */
  explainOther: { ta: "சுருக்கமாகச் சொன்னால்", en: "In short" },
  answerLang: { ta: "பதில் எந்த மொழியில் வேண்டும்?", en: "Answer language" },
  answerLangNote: { ta: "சீட்டுகளைத் தமிழிலும் ஆங்கிலத்திலும் மட்டுமே படிக்க முடியும். பதிலை இந்தி, தெலுங்கு, கன்னடத்திலும் கேட்கலாம். மற்ற மொழிகளில் பதில் எழுத்தில் மட்டுமே; சில மராத்தி பதில்கள் ஆங்கிலத்தில் இருக்கும்.", en: "Documents are read in Tamil and English only. Spoken answers are also in Hindi, Telugu and Kannada. The other languages are text only, and a few Marathi answers are in English." },
  machineTranslated: { ta: "இயந்திர மொழிபெயர்ப்பு; அந்த மொழி பேசுபவர் யாரும் சரிபார்க்கவில்லை.", en: "Machine translated, not reviewed by a native speaker." },
  translationFailed: { ta: "மொழிபெயர்ப்பு எங்கள் சரிபார்ப்பில் தேறவில்லை. அதனால் பதில் ஆங்கிலத்தில் உள்ளது.", en: "The translation failed our check, so this answer is in English." },
  notTranslatedYet: { ta: "இந்தப் பதில் இன்னும் இந்த மொழிக்கு மொழிபெயர்க்கப்படவில்லை. அதனால் ஆங்கிலத்தில் உள்ளது.", en: "This answer is not translated into this language yet, so it is in English." },
  textOnly: { ta: "இந்த மொழியில் பதில் எழுத்தில் மட்டுமே; குரல் இல்லை.", en: "Answers in this language are text only, with no voice." },
  noVoiceInLang: { ta: "இந்த மாதிரிப் பதிலுக்கு இந்த மொழியில் சேமித்த குரல் இல்லை.", en: "This sample answer has no saved voice in this language." },
  lawPlace: { ta: "இந்தச் சட்ட விவரங்கள் தமிழ்நாட்டுக்கு மட்டுமே.", en: "The law shown here is for Tamil Nadu only." },
  readsOnly: { ta: "தமிழிலும் ஆங்கிலத்திலும் உள்ள சீட்டுகளையும் கடிதங்களையும் மட்டுமே படிக்க முடியும்.", en: "Only tickets and letters in Tamil and English can be read." },
  play: { ta: "ஒலியில் கேளுங்கள்", en: "Listen" },
  stop: { ta: "நிறுத்து", en: "Stop" },
  loadingVoice: { ta: "குரல் வருகிறது…", en: "Loading voice…" },
  voiceNotLoaded: { ta: "இந்த இணைய இணைப்பில் குரல் வரவில்லை. மேலே எழுத்தில் உள்ளதும் இதே பதில்தான்.", en: "The voice didn't load on this connection. The text above is the same answer." },
  voiceFailed: { ta: "இப்போது குரலில் சொல்ல முடியவில்லை. மேலே உள்ளதைப் படிக்கலாம், அல்லது மீண்டும் அழுத்தவும்.", en: "The voice is not working right now. You can read the text above, or press again." },
  edit: { ta: "விவரங்களைத் திருத்து", en: "Edit details" },
  delete: { ta: "இந்தச் சீட்டை நீக்கு", en: "Delete this ticket" },
  deleteSure: { ta: "இந்தச் சீட்டும் அதன் படங்களும் நீக்கப்படும். தொடரலாமா?", en: "This deletes the ticket and its photos from this phone. Go ahead?" },
  ticketMissing: { ta: "இந்தச் சீட்டு இந்த ஃபோனில் இல்லை.", en: "This ticket is not on this phone." },
  loading: { ta: "திறக்கிறது…", en: "Opening…" },
  noName: { ta: "பெயர் இல்லை", en: "No name" },
  yourPhotos: { ta: "உங்கள் படம்", en: "Your photo" },
} as const satisfies Record<string, Text>;

/** Puts already worked-out values into a sentence. */
/** The home page and the footer. The first screen shows both languages, the chosen one larger. */
export const HOME = {
  pitch: { ta: "அடகுச் சீட்டு, நகைக்கடன்: உண்மையில் எவ்வளவு ஆகிறது, எப்படிக் குறைவாகக் கட்டலாம்?", en: "Know what your pawn ticket or gold loan really costs, and how to pay less." },
  scan: { ta: "படம் எடு", en: "Scan" },
  sample: { ta: "மாதிரியைப் பார்", en: "Try a sample" },
  example: "உதாரணம் / Example",
  exampleLoan: { ta: "கடன்", en: "Loan" },
  exampleTotal: { ta: "மொத்தம்", en: "Total to pay" },
  exampleSaves: { ta: "{date}-க்குள் கட்டினால் {amount} மிச்சம்", en: "Pay by {date} and save {amount}" },
  isNew: { ta: "புதிதாக வந்தவை", en: "What's new" },
  /** Shown only while the talk button is. */
  newTalk: { title: { ta: "Adagu-வுடன் தமிழில் பேசுங்கள்", en: "Talk to Adagu in Tamil" }, text: { ta: "கடன் விவரங்களைச் சொல்லுங்கள். இன்று எவ்வளவு கட்ட வேண்டும், சில மாதங்கள் கழித்து எவ்வளவு என்று கேளுங்கள்.", en: "Say your loan details, and hear what you owe today or after some months." } },
  news: [
    { title: { ta: "தனிப்பட்ட விவரங்களை மறைத்து ஸ்கேன் செய்யுங்கள்", en: "Cover your personal details before scanning" }, text: { ta: "உங்கள் பெயர், எண்கள் மீது கறுப்புப் பெட்டி வரையுங்கள். படம் அனுப்பப்படும் முன், உங்கள் ஃபோனிலேயே அவை மறைக்கப்படும்.", en: "Draw black boxes over your name and numbers. They are blacked out on your phone, before upload." } },
    { title: { ta: "வங்கி தங்கக் கடனுக்கும் உதவும்", en: "Works for bank gold loans too" }, text: { ta: "அடகுக் கடை விதிகள் பொருந்தாத கடனுக்கு அவை காட்டப்படாது.", en: "No pawn shop rules are shown where they don't apply." } },
  ],
  how: { ta: "எப்படி வேலை செய்கிறது", en: "How it works" },
  steps: [
    { title: { ta: "படம் எடுங்கள்", en: "Photograph" }, text: { ta: "உங்கள் அடகுச் சீட்டையோ நகைக்கடன் கடிதத்தையோ படம் எடுங்கள்.", en: "Take a photo of your pawn ticket or gold loan letter." } },
    { title: { ta: "சரிபாருங்கள்", en: "Check what was read" }, text: { ta: "படித்த ஒவ்வொரு விவரமும், அது எழுதியிருந்த வரியும் தெரியும். தவறு இருந்தால் திருத்துங்கள்.", en: "Each detail is shown with the words it came from. Correct anything that is wrong." } },
    { title: { ta: "விடையைப் பாருங்கள்", en: "See the answer" }, text: { ta: "இன்று வரை வட்டி, கடைசித் தேதி, முன்கூட்டியே கட்டினால் மிச்சம். அடகுச் சீட்டுக்கு, அதற்கான சட்ட விதியும்.", en: "The interest so far, the date to watch, and what paying early saves. For a pawn ticket, the law behind it too." } },
  ],
  trust: { ta: "நம்பலாமா?", en: "Can you trust it?" },
  /** Each must stay true: a name on the paper is seen when the photo is read, so it is not said to be never sent. */
  promises: [
    { ta: "தொகைகளையும் தேதிகளையும் கணக்கிடுவது எங்கள் நிரல்; AI அல்ல.", en: "Amounts and dates are worked out by code, not by AI." },
    { ta: "கேள்விகளிலும் குரலிலும் உங்கள் பெயரை நாங்கள் சேர்ப்பதே இல்லை. ஆனால் படம் அப்படியே Sarvam-க்குச் செல்லும்; அதனால் உங்கள் பெயரை மறைத்துக்கொள்ளலாம்.", en: "We never add your name to questions or voice. The photo itself goes to Sarvam, so you can cover your name." },
    { ta: "சட்ட விவரங்கள் தகவல் மட்டுமே; ஆலோசனை அல்ல.", en: "What we show of the law is information, not advice." },
  ],
  built: { ta: "Sarvam AI கொண்டு உருவானது", en: "Built with Sarvam AI" },
  products: [
    { name: "Document AI", does: { ta: "படத்தில் உள்ளதைப் படிக்கிறது", en: "reads the photo" } },
    { name: "Sarvam-105B", does: { ta: "கேள்விக்கான விடையைத் தேர்ந்தெடுக்கிறது; தொகைகளை நிரல் நிரப்புகிறது", en: "answers questions; code fills in the figures" } },
    { name: "Saaras", does: { ta: "நீங்கள் பேசுவதைக் கேட்டு எழுத்தாக்குகிறது", en: "hears your question" } },
    { name: "Bulbul", does: { ta: "பதிலைப் பேசுகிறது", en: "speaks the answer" } },
    { name: "Mayura", does: { ta: "எங்கள் நிலையான வாக்கியங்களை ஒரு முறை ஒன்பது மொழிகளுக்கு மொழிபெயர்த்தது; நீங்கள் கேட்டால் சீட்டில் உள்ள வாக்கியத்தையும் மொழிபெயர்க்கும்", en: "translated our fixed sentences once, into nine languages, and translates a term from your paper when you ask" } },
  ],
  about: { ta: "Adagu பற்றி", en: "About" },
  aboutText: [
    { ta: "நகையை அடகு வைத்தவர்கள் தங்கள் சீட்டையும் கடிதத்தையும் புரிந்துகொள்ள Adagu உதவுகிறது. தமிழ்நாட்டு அடகுச் சீட்டுகளையும் நிதி நிறுவன நகைக்கடன் கடிதங்களையும் படிக்கும்.", en: "Adagu helps people who have pledged gold understand their own paper. It reads Tamil Nadu pawn tickets and finance-company gold loan letters." },
    { ta: "தமிழிலும் ஆங்கிலத்திலும் உள்ளவற்றை மட்டுமே படிக்கும். பதில்கள் இந்தி, தெலுங்கு, கன்னடத்திலும் உண்டு; மலையாளம், வங்காளம், மராத்தி, குஜராத்தி, ஒடியா, பஞ்சாபியிலும் எழுத்தில் உண்டு. அவை இயந்திர மொழிபெயர்ப்பு, அந்த மொழி பேசுபவர் யாரும் சரிபார்க்கவில்லை. சட்ட விவரங்கள் தமிழ்நாட்டுக்கு மட்டுமே.", en: "It reads Tamil and English only. Answers also come in Hindi, Telugu and Kannada, and as text only in Malayalam, Bengali, Marathi, Gujarati, Odia and Punjabi. Those are machine translated and not reviewed by a native speaker. The law shown is for Tamil Nadu only." },
  ],
  privacy: { ta: "தனியுரிமை", en: "Privacy" },
  privacyText: [
    { ta: "உங்கள் சீட்டுகளை Adagu இந்த ஃபோனில் மட்டுமே சேமிக்கும்; எங்கள் சர்வரில் சேமிக்காது. தொகைகளும் தேதிகளும் உள்ள பதிலின் ஒலி மட்டும், இணைப்பு தடைபட்டால் மீண்டும் அனுப்புவதற்காக, அங்கே 10 நிமிடம் இருக்கும். படிப்பதற்காக, படம் எங்கள் சர்வர் வழியாக Sarvam AI-க்குச் செல்லும். Sarvam அதை இயல்பாக 45 நாட்கள் வைத்திருக்கும்.", en: "Adagu saves your tickets only on this phone. They are not stored on our server. It keeps only the spoken answer, with its amounts and dates, for 10 minutes, so it can be sent again if the connection drops. To be read, a photo goes through our server to Sarvam AI, which keeps it for 45 days by default." },
    { ta: "கேள்வி கேட்டால், உங்கள் குரல், கேள்வி, தொகைகள், தேதிகள் Sarvam AI-க்குச் செல்லும்; உங்கள் பெயரையோ சீட்டு எண்ணையோ நாங்கள் சேர்ப்பதில்லை. சீட்டில் உள்ள ஒரு வாக்கியத்தை மொழிபெயர்க்கச் சொன்னால், அந்த வாக்கியம் மட்டும் செல்லும்.", en: "If you ask a question, your recording, the question, the amounts and the dates go to Sarvam AI. We do not add your name or ticket number. If you ask for a sentence on your paper to be translated, only that sentence goes." },
  ],
  pages: { ta: "இந்தப் பக்கத்தில்", en: "On this site" },
  github: { ta: "GitHub-இல் நிரல்", en: "Code on GitHub" },
  synthetic: { ta: "மாதிரி ஆவணங்கள் அனைத்தும் கற்பனையே.", en: "All demo documents are synthetic." },
  hackathon: "Sarvam Year-End Hackathon, December 2026",
} as const;

/** Talking to the voice agent, on the home page. */
export const TALK = {
  start: { ta: "Adagu-வுடன் பேசுங்கள்", en: "Talk to Adagu" },
  stop: { ta: "பேச்சை முடி", en: "End the talk" },
  sent: { ta: "உங்கள் பேச்சைப் புரிந்துகொள்ள குரல் Sarvam-க்குச் செல்லும். ஒலிப்பதிவும் உரையும் Adagu-வின் Sarvam கணக்கில் 15 நாட்கள் வைக்கப்பட்டு பின் நீக்கப்படும்.", en: "Your voice goes to Sarvam to be understood. The recording and transcript are kept in Adagu's Sarvam account and deleted after 15 days." },
  starting: { ta: "இணைக்கிறது…", en: "Connecting…" },
  listening: { ta: "கேட்கிறேன், தமிழில் பேசுங்கள். 3 நிமிடம் வரை பேசலாம்.", en: "Listening. Speak in Tamil, for up to 3 minutes." },
  speaking: { ta: "பேசுகிறேன்…", en: "Speaking…" },
  ended: { ta: "பேச்சு முடிந்தது.", en: "The talk has ended." },
  nearEnd: { ta: "இன்னும் 30 வினாடிகள்", en: "30 seconds left" },
  timeUp: { ta: "நேரம் முடிந்தது. மீண்டும் பேச பட்டனை அழுத்துங்கள்.", en: "Time's up. Tap the button to talk again." },
  privacy: { ta: "Adagu-வுடன் பேசினால், உங்கள் குரல் ஃபோனிலிருந்து நேராக Sarvam AI-க்குச் செல்லும்; ஒலிப்பதிவும் உரையும் Adagu-வின் Sarvam கணக்கில் 15 நாட்கள் வைக்கப்பட்டு பின் நீக்கப்படும். நீங்கள் சொல்லும் தொகை, தேதி, வட்டி மட்டும் கணக்கிட எங்கள் சர்வருக்கு வரும்; அதை எங்கள் சர்வர் சேமிப்பதில்லை. பெயரையோ ஃபோன் எண்ணையோ சொல்ல வேண்டாம்.", en: "If you talk to Adagu, your voice goes straight from your phone to Sarvam AI, and the recording and transcript are kept in Adagu's Sarvam account and deleted after 15 days. Only the amount, date and rate you say come to our server, to be worked out, and our server does not save them. Please do not say your name or phone number." },
} as const;
export const TALK_PROBLEM = {
  mic_blocked: { ta: "மைக்கைப் பயன்படுத்த அனுமதி இல்லை. உலாவி அமைப்பில் மைக்கை அனுமதிக்கவும், அல்லது சீட்டைப் படம் எடுங்கள்.", en: "The microphone is blocked. Allow it in the browser settings, or scan your ticket." },
  mic_failed: { ta: "மைக்கைத் திறக்க முடியவில்லை. சீட்டைப் படம் எடுத்துப் பார்க்கலாம்.", en: "The microphone could not be opened. You can scan your ticket." },
  too_many: { ta: "ஒரு நிமிடம் கழித்து மீண்டும் முயலுங்கள்.", en: "Please try again in a minute." },
  daily_cap: { ta: "இன்று பேசக்கூடிய நேரம் முடிந்துவிட்டது. நாளை மீண்டும் வாருங்கள். இப்போது சீட்டைப் படம் எடுத்துப் பார்க்கலாம்.", en: "Today's talking time is all used up. Please come back tomorrow. You can scan your ticket now." },
  live_off: LIVE_OFF,
  agent_failed: { ta: "இப்போது பேச முடியவில்லை. சிறிது நேரம் கழித்து முயலுங்கள், அல்லது சீட்டைப் படம் எடுங்கள்.", en: "Talking is not working right now. Try again in a while, or scan your ticket." },
} as const;

/** An address that leads nowhere. */
export const NOT_FOUND = {
  title: { ta: "இந்தப் பக்கம் இல்லை", en: "This page does not exist" },
  text: { ta: "இணைப்பு தவறாக இருக்கலாம், அல்லது பக்கம் மாறியிருக்கலாம்.", en: "The link may be wrong, or the page may have moved." },
  home: { ta: "முகப்புக்குச் செல்", en: "Go to the home page" },
};

/** The paper's own sentences, and translating one of them. */
export const TERMS = {
  onTicket: { ta: "சீட்டில் எழுதியிருப்பது", en: "What the ticket itself says" },
  onLetter: { ta: "கடிதத்தில் எழுதியிருப்பது", en: "What the letter itself says" },
  rule: { ta: "வட்டி விதி", en: "Interest rule" },
  default: { ta: "பணம் கட்டாவிட்டால்", en: "If you do not pay" },
  translate: { ta: "இதை என் மொழியில் படி", en: "Translate this term" },
  asking: { ta: "மொழிபெயர்க்கிறது…", en: "Translating…" },
  failedCheck: { ta: "மொழிபெயர்ப்பில் எண்களோ எழுத்துகளோ சரியாக வரவில்லை. அதனால் அதைக் காட்டவில்லை; மேலே உள்ள அச்சிட்ட வாக்கியத்தைப் பாருங்கள்.", en: "The translation failed our check of its numbers and letters, so it is not shown. Use the printed sentence above." },
  translate_failed: ASK_PROBLEM.translate_failed,
  too_many: TOO_MANY,
  daily_cap: { ta: "இன்றைய மொழிபெயர்ப்புகளின் எண்ணிக்கை முடிந்துவிட்டது. நாளை மீண்டும் முயலுங்கள். அச்சிட்ட வாக்கியம் மேலே உள்ளது.", en: "Today's free translations are all used up. Please try again tomorrow. The printed sentence is above." },
  privacy: { ta: "அழுத்தினால் அந்த ஒரு வாக்கியம் மட்டும் Sarvam AI-க்குச் செல்லும்.", en: "Pressing it sends only that sentence to Sarvam AI." },
  privacySample: { ta: "இது நேரடி மொழிபெயர்ப்பு: அழுத்தினால் அந்த ஒரு வாக்கியம் மட்டும் Sarvam AI-க்குச் செல்லும்.", en: "This is translated live: pressing it sends only that sentence to Sarvam AI." },
} as const satisfies Record<string, Text>;

/** Comparing with a rate the person was quoted elsewhere. */
export const COMPARE = {
  title: { ta: "வேறு இடத்து வட்டியுடன் ஒப்பிடுங்கள்", en: "Compare with a rate from elsewhere" },
  onPhone: { ta: "நீங்கள் எழுதும் விகிதம் இந்த ஃபோனை விட்டு வெளியே போகாது.", en: "The rate you type here does not leave this phone." },
  rate: { ta: "அங்கே சொன்ன வட்டி விகிதம் (%)", en: "The rate they told you (%)" },
  unit: { ta: "அந்த வட்டி எதற்கு?", en: "That rate is" },
  go: { ta: "ஒப்பிடு", en: "Compare" },
  example: { ta: "உதாரணம்: {rate}% {unit}", en: "Example: {rate}% {unit}" },
  exampleTag: { ta: "உதாரணம் மட்டும். எந்த வங்கியின் விகிதமும் அல்ல.", en: "Only an example. Not any bank's rate." },
  badRate: { ta: "இந்த விகிதத்தை ஒப்பிட முடியாது. ஆண்டுக்கு 0.1% முதல் 60% வரை, அல்லது மாதத்துக்கு 5% வரை எழுதுங்கள். மாதமா, ஆண்டா என்றும் பாருங்கள்.", en: "This rate cannot be compared. Type 0.1% to 60% a year, or up to 5% a month. Check whether it is monthly or yearly too." },
  /** Also spoken, so it has no digits. */
  badRateSaid: { ta: "இந்த விகிதத்தை ஒப்பிட முடியாது. ஆண்டுக்கு அறுபது சதவீதம் வரை, அல்லது மாதத்துக்கு ஐந்து சதவீதம் வரை உள்ள விகிதத்தைக் கேளுங்கள்.", en: "This rate cannot be compared. Ask about a rate up to sixty per cent a year, or five per cent a month." },
  noUnit: { ta: "மாதத்துக்கா, ஆண்டுக்கா என்று தேர்ந்தெடுங்கள்.", en: "Choose per month or per year." },
  whichUnit: { ta: "அந்த வட்டி மாதத்துக்கா, ஆண்டுக்கா? அதையும் சேர்த்து மீண்டும் கேளுங்கள்.", en: "Is that rate for a month or for a year? Ask again and say which." },
  /** From now on. The interest already owed is a separate, smaller line. */
  less: { ta: "அங்கே மாற்றினால் இனி மாதத்துக்கு {amount} குறைவு.", en: "Interest there would be {amount} a month less from now." },
  more: { ta: "அங்கே மாற்றினால் இனி மாதத்துக்கு {amount} அதிகம்.", en: "Interest there would be {amount} a month more from now." },
  same: { ta: "அங்கே மாற்றினாலும் வட்டி இதே அளவுதான்.", en: "Interest there would be the same from now." },
  atRate: { ta: "இது {rate} வட்டியில், கட்டணங்கள் சேர்க்காமல்.", en: "This is at {rate}, before fees." },
  soFarTicket: { ta: "இதுவரை ஆன வட்டி இந்தச் சீட்டின்படி {here}; அங்கே என்றால் {there}.", en: "Interest so far on this ticket is {here}; there it would have been {there}." },
  soFarLetter: { ta: "இதுவரை ஆன வட்டி இந்தக் கடிதத்தின்படி {here}; அங்கே என்றால் {there}.", en: "Interest so far on this letter is {here}; there it would have been {there}." },
  owedStays: { ta: "இப்போது மாற்றினாலும் இந்த வட்டி குறையாது.", en: "Moving the loan now does not reduce the interest already owed here." },
  leavesOut: { ta: "இந்த ஒப்பீட்டில் செயலாக்கக் கட்டணம், நகை மதிப்பீட்டுக் கட்டணம், நகையை மாற்றும் செலவு சேரவில்லை.", en: "This comparison leaves out processing fees, valuation charges and the cost of moving the gold." },
  askLender: { ta: "புதிதாகக் கடன் தருபவரிடம் எல்லாக் கட்டணங்களையும் கேளுங்கள்.", en: "Ask the new lender for their full charges." },
} satisfies Record<string, Text>;

/** Paying on another day, and what happens if it is not paid. Our own sentences, filled in by lib/rules/later.ts. */
export const LATER = {
  today: { ta: "இன்று மொத்தம் கட்ட வேண்டியது {TOTAL}.", en: "The total to pay today is {TOTAL}." },
  interestNow: { ta: "இன்று வரை வட்டி {NOW}.", en: "The interest so far is {NOW}." },
  onDate: { ta: "{DATE} அன்று கட்டினால் வட்டி {INTEREST}, மொத்தம் {TOTAL}.", en: "If you pay on {DATE}, the interest is {INTEREST} and the total {TOTAL}." },
  same: { ta: "{DATE} அன்று கட்டினாலும் அதே தொகைதான்.", en: "If you pay on {DATE}, it is the same amount." },
  more: { ta: "இது இன்றைவிட {MORE} அதிகம்.", en: "That is {MORE} more than today." },
  noRate: { ta: "{DATE} அன்றைக்கான வட்டி விகிதம் கடிதத்தில் இல்லை.", en: "The letter gives no interest rate for {DATE}." },
  closes: { ta: "ஆம், முழுத் தொகையையும் கட்டினால் அசலும் வட்டியும் முடிந்துவிடும்; வேறு கட்டணம் உண்டா என்று கேளுங்கள்.", en: "Yes, paying the full amount clears the loan amount and the interest. Ask whether there is any other charge." },
  grows: { ta: "கட்டாவிட்டால் வட்டி ஒவ்வொரு நாளும் கூடிக்கொண்டே போகும்.", en: "If you do not pay, the interest grows every day." },
  /** Only when the letter says that a new rate goes back to the loan date. */
  whole: { ta: "{DATE}-க்குப் பிறகு கட்டினால், கடன் எடுத்த நாளிலிருந்தே முழுக் காலத்துக்கும் {RATE} வட்டி.", en: "If you pay after {DATE}, the rate is {RATE} for the whole period, from the day you took the loan." },
  /** Only when the letter says that a new rate is for new days. */
  newDays: { ta: "{DATE} முதல் வரும் நாட்களுக்கு மட்டும் {RATE} வட்டி; அதற்கு முந்தைய நாட்களுக்குப் பழைய விகிதமே.", en: "Only the days from {DATE} on are at {RATE}; the days before that stay at the old rate." },
  other: { ta: "{DATE} முதல் வட்டி விகிதம் {RATE} ஆக மாறும்.", en: "From {DATE} the interest rate becomes {RATE}." },
  ends: { ta: "கடன் காலம் {DATE} அன்று முடியும்.", en: "The loan period ends on {DATE}." },
  ended: { ta: "கடன் காலம் {DATE} அன்று முடிந்துவிட்டது.", en: "The loan period ended on {DATE}." },
  notSaid: { ta: "கடன் காலம் முடிந்த பிறகு என்ன ஆகும் என்று இந்தக் கடிதம் சொல்லவில்லை; கடன் கொடுத்தவரிடம் கேளுங்கள்.", en: "The letter doesn't say what happens after the loan period ends; ask the lender." },
  /** For a letter read before Adagu looked for this term. */
  seeTerms: { ta: "கடன் காலம் முடிந்த பிறகு என்ன ஆகும் என்பதைக் கடிதத்தின் விதிகளில் பாருங்கள்; கடன் கொடுத்தவரிடமும் கேளுங்கள்.", en: "See the letter's terms for what happens after the loan period ends, and ask the lender." },
  letterSays: { ta: "கட்டாவிட்டால் என்ன என்று உங்கள் கடிதம் சொல்கிறது: {CLAUSE}.", en: "Your letter says this about not paying: {CLAUSE}." },
  auction: { ta: "நகையை ஏலம் விடலாம்", en: "the jewel may be auctioned" },
  auctionAfterNotice: { ta: "அறிவிப்பு கொடுத்த பிறகு நகையை ஏலம் விடலாம்", en: "the jewel may be auctioned after notice is given" },
  readIt: { ta: "அதைத் திரையில் படிக்கலாம்", en: "you can read it on the screen" },
  redeemPassed: { ta: "நகையை மீட்கக் கடைசித் தேதி {DATE}; அது முடிந்துவிட்டது.", en: "The last date to redeem the jewel was {DATE}; it has passed." },
  perMonth: { ta: "கட்டாவிட்டால் மாதத்துக்கு {AMOUNT} வட்டி கூடும்.", en: "If you do not pay, {AMOUNT} interest is added a month." },
  interestThen: { ta: "கட்டாவிட்டால் {DATE} அன்று வட்டி {AMOUNT} ஆகும்.", en: "If you do not pay, the interest becomes {AMOUNT} on {DATE}." },
} satisfies Record<string, Text>;

export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name])).replace(/\b1 (day|month|second)s\b/g, "1 $1");
