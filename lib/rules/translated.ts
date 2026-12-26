/**
 * Answers in nine languages other than Tamil. Mayura translated our English sentences with their placeholders
 * (scripts/translate_lines.ts), and the results are saved in data/translations.json. Code checks each
 * one and fills in the figures. If any sentence of an answer fails, the whole answer is shown in English.
 */
import data from "../../data/translations.json";
import { formatDate, LONG_MONTHS } from "./dates";
import { formatRupees, type Rate } from "./interest";
import { EN, type LineKey } from "./lines_en";

export const TRANSLATED = ["hi", "te", "kn", "ml", "bn", "mr", "gu", "or", "pa"] as const;
export type TranslatedLang = (typeof TRANSLATED)[number];
/** Only the CORE sentences are translated, and only sample L1's summary has a voice. */
export const TEXT_ONLY: readonly TranslatedLang[] = ["ml", "bn", "mr", "gu", "or", "pa"];
/** The language an answer is really in: English when the translation could not be used. */
export type AnswerText = { lang: TranslatedLang | "en"; shown: string; spoken: string; fellBack: string | null };

export interface Values {
  /** Paise. */
  AMOUNT?: number;
  /** ISO. */
  DATE?: string;
  DAYS?: number;
  RATE?: Pick<Rate, "rate" | "unit">;
}
export interface Line {
  key: LineKey;
  values: Values;
  /** The paper's own words, shown after the sentence as they are. Not spoken. */
  quote?: string;
}
export const line = (key: LineKey, values: Values = {}, quote?: string): Line => (quote ? { key, values, quote } : { key, values });

// ---- the check ----

export type TranslationFault = "missing" | "not_yet" | "empty" | "lost_placeholder" | "has_digit" | "other_script";
const SCRIPT: Record<TranslatedLang, RegExp> = {
  hi: /^[\p{Script=Devanagari}\u200c\u200d\s.,;:!?'"“”‘’()।-]*$/u,
  te: /^[\p{Script=Telugu}\u200c\u200d\s.,;:!?'"“”‘’()-]*$/u,
  kn: /^[\p{Script=Kannada}\u200c\u200d\s.,;:!?'"“”‘’()-]*$/u,
  ml: /^[\p{Script=Malayalam}\u200c\u200d\s.,;:!?'"“”‘’()-]*$/u,
  bn: /^[\p{Script=Bengali}\u200c\u200d\s.,;:!?'"“”‘’()।-]*$/u,
  mr: /^[\p{Script=Devanagari}\u200c\u200d\s.,;:!?'"“”‘’()।-]*$/u,
  gu: /^[\p{Script=Gujarati}\u200c\u200d\s.,;:!?'"“”‘’()।-]*$/u,
  or: /^[\p{Script=Oriya}\u200c\u200d\s.,;:!?'"“”‘’()।-]*$/u,
  pa: /^[\p{Script=Gurmukhi}\u200c\u200d\s.,;:!?'"“”‘’()।-]*$/u,
};
const slots = (text: string) => [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!).sort().join();

/** Null when every placeholder is still there exactly as often, and no digit or other script has come in. */
export function checkTranslation(source: string, text: unknown, lang: TranslatedLang): TranslationFault | null {
  if (text === undefined) return "not_yet";
  if (typeof text !== "string") return "missing";
  const words = text.replace(UNIT_AGAIN, " ").replace(/\{[^{}]*\}/g, " ");
  if (!/\p{L}/u.test(words)) return "empty";
  if (/\p{N}/u.test(words)) return "has_digit"; // in any script
  if (slots(text) !== slots(source)) return "lost_placeholder";
  return SCRIPT[lang].test(words) ? null : "other_script"; // a stray brace or an untranslated word
}

/** Mayura returns one paragraph for several lines. Null unless it has exactly one sentence for each. */
export function splitSentences(text: string, count: number): string[] | null {
  const parts = text.trim().split(/(?<=[।.!?])\s+/u);
  return parts.length === count ? parts : null;
}

// ---- filling in the figures ----

/** Month names and units are ours, not Mayura's, so a figure is always written the same way. */
const WORDS: Record<TranslatedLang | "en", { months: readonly string[]; per: Record<Rate["unit"], string>; rupees: string; paise: string; percent: (n: string) => string }> = {
  en: { months: LONG_MONTHS.en, per: { per_annum: "a year", per_month: "a month" }, rupees: "rupees", paise: "paise", percent: (n) => `${n} per cent` },
  hi: {
    months: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
    per: { per_annum: "सालाना", per_month: "हर महीने" }, rupees: "रुपये", paise: "पैसे", percent: (n) => `${n} प्रतिशत`,
  },
  te: {
    months: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
    per: { per_annum: "సంవత్సరానికి", per_month: "నెలకు" }, rupees: "రూపాయలు", paise: "పైసలు", percent: (n) => `${n} శాతం`,
  },
  kn: {
    months: ["ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್"],
    per: { per_annum: "ವರ್ಷಕ್ಕೆ", per_month: "ತಿಂಗಳಿಗೆ" }, rupees: "ರೂಪಾಯಿ", paise: "ಪೈಸೆ", percent: (n) => `ಶೇಕಡಾ ${n}`,
  },
  ml: {
    months: ["ജനുവരി", "ഫെബ്രുവരി", "മാർച്ച്", "ഏപ്രിൽ", "മേയ്", "ജൂൺ", "ജൂലൈ", "ഓഗസ്റ്റ്", "സെപ്റ്റംബർ", "ഒക്ടോബർ", "നവംബർ", "ഡിസംബർ"],
    per: { per_annum: "പ്രതിവർഷം", per_month: "പ്രതിമാസം" }, rupees: "രൂപ", paise: "പൈസ", percent: (n) => `${n} ശതമാനം`,
  },
  bn: {
    months: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
    per: { per_annum: "বার্ষিক", per_month: "মাসিক" }, rupees: "টাকা", paise: "পয়সা", percent: (n) => `${n} শতাংশ`,
  },
  mr: {
    months: ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"],
    per: { per_annum: "वार्षिक", per_month: "दरमहा" }, rupees: "रुपये", paise: "पैसे", percent: (n) => `${n} टक्के`,
  },
  gu: {
    months: ["જાન્યુઆરી", "ફેબ્રુઆરી", "માર્ચ", "એપ્રિલ", "મે", "જૂન", "જુલાઈ", "ઑગસ્ટ", "સપ્ટેમ્બર", "ઑક્ટોબર", "નવેમ્બર", "ડિસેમ્બર"],
    per: { per_annum: "વાર્ષિક", per_month: "દર મહિને" }, rupees: "રૂપિયા", paise: "પૈસા", percent: (n) => `${n} ટકા`,
  },
  or: {
    months: ["ଜାନୁଆରୀ", "ଫେବୃଆରୀ", "ମାର୍ଚ୍ଚ", "ଏପ୍ରିଲ", "ମଇ", "ଜୁନ", "ଜୁଲାଇ", "ଅଗଷ୍ଟ", "ସେପ୍ଟେମ୍ବର", "ଅକ୍ଟୋବର", "ନଭେମ୍ବର", "ଡିସେମ୍ବର"],
    per: { per_annum: "ବାର୍ଷିକ", per_month: "ମାସିକ" }, rupees: "ଟଙ୍କା", paise: "ପଇସା", percent: (n) => `${n} ପ୍ରତିଶତ`,
  },
  pa: {
    months: ["ਜਨਵਰੀ", "ਫ਼ਰਵਰੀ", "ਮਾਰਚ", "ਅਪ੍ਰੈਲ", "ਮਈ", "ਜੂਨ", "ਜੁਲਾਈ", "ਅਗਸਤ", "ਸਤੰਬਰ", "ਅਕਤੂਬਰ", "ਨਵੰਬਰ", "ਦਸੰਬਰ"],
    per: { per_annum: "ਸਾਲਾਨਾ", per_month: "ਹਰ ਮਹੀਨੇ" }, rupees: "ਰੁਪਏ", paise: "ਪੈਸੇ", percent: (n) => `${n} ਪ੍ਰਤੀਸ਼ਤ`,
  },
};
/** Mayura sometimes adds the word for rupees after an amount, or for per cent after a rate. The value already says it. */
const UNIT_AGAIN = /(\{RATE\})\s*(?:%|(?:प्रतिशत|శాతం|ശതമാനം|শতাংশ|टक्के|ટકા|ପ୍ରତିଶତ|ਪ੍ਰਤੀਸ਼ਤ|ਫ਼ੀਸਦੀ)(?![\p{L}\p{M}]))|(\{AMOUNT\})\s*(?:रुपये|रुपए|रुपयों|రూపాయలు|రూపాయల|ರೂಪಾಯಿಗಳು|ರೂಪಾಯಿ|രൂപ|টাকা|રૂપિયા|ଟଙ୍କା|ਰੁਪਏ)(?![\p{L}\p{M}])/gu;

function value(name: string, values: Values, lang: TranslatedLang | "en", as: "shown" | "spoken"): string {
  const words = WORDS[lang];
  if (name === "AMOUNT" && values.AMOUNT !== undefined) {
    const shown = formatRupees(values.AMOUNT);
    if (as === "shown") return shown;
    const [whole, paise] = shown.slice(1).split(".") as [string, string];
    return `${whole} ${words.rupees}${paise === "00" ? "" : ` ${Number(paise)} ${words.paise}`}`;
  }
  if (name === "DATE" && values.DATE !== undefined) {
    if (lang === "en") return formatDate(values.DATE, "en");
    const [day, , year] = formatDate(values.DATE, "en").split(" ");
    const month = words.months[Number(values.DATE.slice(5, 7)) - 1];
    // Said day first, "30 … 2026" in Telugu begins just like "32": thirty, two thousand.
    return lang === "te" && as === "spoken" ? `${year} ${month} ${day}` : `${day} ${month} ${year}`;
  }
  if (name === "DAYS" && values.DAYS !== undefined) return String(values.DAYS);
  if (name === "RATE" && values.RATE) {
    const { rate, unit } = values.RATE;
    const percent = as === "shown" ? `${rate}%` : words.percent(rate);
    return lang === "en" ? `${percent} ${words.per[unit]}` : `${words.per[unit]} ${percent}`;
  }
  throw new Error(`no value for ${name}`);
}

const say = (lines: readonly Line[], template: (l: Line) => string, lang: TranslatedLang | "en", as: "shown" | "spoken") =>
  lines.map((l) => {
    const text = template(l).replace(UNIT_AGAIN, "$1$2").replace(/\{(\w+)\}/g, (_, name: string) => value(name, l.values, lang, as)).replace(/\b1 days\b/g, "1 day");
    return l.quote && as === "shown" ? `${text} (“${l.quote}”)` : text;
  }).join(" ");

export type Translations = Record<TranslatedLang, Record<string, string | null>>;
export const SAVED = data.lines as Translations;

/** The answer in this language, or all of it in English if one sentence cannot be used. */
export function answerIn(lang: TranslatedLang, lines: readonly Line[], saved: Translations = SAVED): AnswerText {
  for (const { key } of lines) {
    const fault = checkTranslation(EN[key], saved[lang][EN[key]], lang);
    if (!fault) continue;
    console.info(`translation: ${lang} ${key} not used (${fault}), answered in English`);
    const english = (l: Line) => EN[l.key];
    return { lang: "en", shown: say(lines, english, "en", "shown"), spoken: say(lines, english, "en", "spoken"), fellBack: `${key}: ${fault}` };
  }
  // Malayalam joins "is" to the word for rupees.
  const own = (l: Line) => saved[lang][EN[l.key]]!.replace(/(\{AMOUNT\})\s*രൂപയാണ്/gu, "$1 ആണ്");
  return { lang, shown: say(lines, own, lang, "shown"), spoken: say(lines, own, lang, "spoken"), fellBack: null };
}
