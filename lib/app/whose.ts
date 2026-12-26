/**
 * Which ticket a question is about, decided by code before the model is asked: this ticket's figures
 * given for another one would look right and be wrong.
 *
 * A relative's ticket or jewel ("அம்மாவோட சீட்டு") is taken to be the one on the screen, because
 * families keep each other's tickets here. A relative's loan ("என் தம்பி லோன்"), and anything of a
 * neighbour or friend, is taken to be a different one. A word for "loan" alone means nothing: "இந்த லோன்"
 * and "this loan" are the open document.
 */
const KIN = "எங்கம்மா|எங்கப்பா|எங்கக்கா|எங்கண்ண|அக்கா|தங்கை|தங்கச்சி|தம்பி|அண்ண|அண்ணி|அம்மா|அப்பா|பாட்டி|தாத்தா|மாமா|மாமி|மாமனார்|அத்தை|சித்தி|சித்தப்பா|பெரியப்பா|பெரியம்மா|மச்சான்|கணவ|புருஷ|வீட்டுக்கார|மனைவி|பொண்டாட்டி|மகன்|மகள்|மகளோ|பையன்|பொண்ணு";
const OUTSIDER = "பக்கத்து\\s?வீட்|எதிர்\\s?வீட்|நண்ப|தோழி|ஃப்ரெண்ட்|பிரெண்ட்";
const KIN_EN = "sister|brother|mother|father|mom|mum|dad|husband|wife|son|daughter|uncle|aunt|grandmother|grandfather";
const LOAN = "லோன|கடன|நகைக்கடன";
const PAPER = "சீட்டு|சீட்ட|அடகு|நகை|கடித|லெட்டர்";
const TIME = "மாச|மாத|நாள|வார|வருஷ|வருட|ஆண்டு";

/** Up to `most` words in between, none of which says "my" or "this" or a length of time. */
const between = (most: number) => `(?:(?!என்|எங்க|இந்த|இது|${TIME})[^\\s,.!?]+\\s+){0,${most}}`;
const START = "(?:^|\\s)";
const REST = "[^\\s,.!?]*";
const DIFFERENT = new RegExp([
  // Another ticket or loan, whoever's it is.
  `${START}(?:இன்னொ|வேற|வேறு|வேறொ|மற்ற|மத்த|அடுத்த|பழைய|இரண்டா[மவ]|ரெண்டா[மவ]|மூன்றா[மவ]|மூணா[மவ]|\\d+\\s?-?(?:வது|ஆவது|ஆம்|ம்))${REST}\\s+${between(1)}(?:${LOAN}|${PAPER})`,
  `${START}(?:${LOAN}|${PAPER})${REST}\\s+(?:இன்னொ|வேற|வேறொ|இரண்டாவ|ரெண்டாவ)`,
  // A relative's loan, but not "அம்மாவோட கடன் சீட்டு", which names the paper.
  `${START}(?:${KIN})${REST}\\s+${between(3)}(?:${LOAN})${REST}(?!${REST}\\s+(?:சீட்ட|கடித|லெட்டர்))`,
  `${START}(?:${LOAN})${REST}\\s+${between(1)}(?:என்\\s+|எங்க\\s+)?(?:${KIN})${REST}(?:ோட|ுடைய)`,
  `${START}(?:${OUTSIDER})${REST}\\s+${between(3)}(?:${LOAN}|${PAPER})`,
  "\\b(?:other|another|second|third|2nd|3rd|different|older?|previous|next)\\s+(?:(?!month|week|year|day)\\w+\\s+){0,2}(?:ticket|loan|jewel|letter)",
  `\\b(?:${KIN_EN})(?:'s|’s)?\\s+(?:\\w+\\s+){0,2}loan(?!\\s+(?:letter|ticket|paper))`,
  `\\bloan\\s+(?:of|for)\\s+(?:my\\s+)?(?:${KIN_EN})`,
  "\\b(?:friend|neighbou?r)(?:'s|’s)?\\s+(?:\\w+\\s+){0,2}(?:ticket|loan|pawn|jewel|gold|letter)",
].join("|"), "iu");
const RELATIVE = new RegExp(`${START}(?:${KIN})|\\b(?:${KIN_EN})\\b`, "iu");

const THIS = new RegExp(`${START}இந்த\\S*\\s+(?:${LOAN}|${PAPER})${REST}|\\bthis\\s+(?:gold\\s+)?(?:loan|ticket|letter)\\b`, "giu");

/** The question calls it a loan, which says nothing about which one, so the model must not guess from that. */
export const namesLoan = (text: string) => new RegExp(`(?:${LOAN})|\\bloan`, "iu").test(text.normalize("NFC"));

/** True if the text mentions a relative at all. */
export const namesRelative = (text: string) => RELATIVE.test(text.normalize("NFC"));

export type Whose = "different_ticket" | "relative" | "own";
export function whoseTicket(question: string): Whose {
  const text = question.normalize("NFC");
  return DIFFERENT.test(text.replace(THIS, " ")) ? "different_ticket" : namesRelative(text) ? "relative" : "own";
}
