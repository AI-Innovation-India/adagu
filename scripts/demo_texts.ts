import { demoTickets } from "../lib/app/demo";
import { DEMO_DATE } from "../lib/app/demo_date";
import { demoWords } from "../lib/app/demo_words";
import { homeCard } from "../lib/app/home";
import { cardSpeech, notesSpeech, resultSummary, summaryLines } from "../lib/rules/explanation";
import { answerIn, TEXT_ONLY, TRANSLATED } from "../lib/rules/translated";

/** Every text the demo screens can speak, by file name. */
export function demoTexts(): [name: string, text: string][] {
  return demoTickets().flatMap((ticket) => {
    const { result } = homeCard(ticket, DEMO_DATE);
    if (!result) throw new Error(`${ticket.id} could not be worked out`);
    const all = [["summary", resultSummary(result, "spoken")], ["card", cardSpeech(result)], ["notes", notesSpeech(result)]] as const;
    return all.flatMap(([what, text]) => (text ? [[`${ticket.id}_${what}`, demoWords(text, "spoken")] as [string, string]] : []));
  });
}

/** The samples whose main answer has a saved voice in the translated languages. The text-only ones have it for L1. */
export const OTHER_VOICED = ["L1", "T1", "T2"];
export function otherTexts() {
  return demoTickets().filter(({ id }) => OTHER_VOICED.includes(id)).flatMap((ticket) => {
    const { lines } = summaryLines(homeCard(ticket, DEMO_DATE).result!)!;
    return TRANSLATED.filter((lang) => ticket.id === "L1" || !TEXT_ONLY.includes(lang)).map((lang) => {
      const answer = answerIn(lang, lines);
      if (answer.fellBack) throw new Error(`${ticket.id} ${lang}: ${answer.fellBack}`);
      return { sample: ticket.id, name: `${ticket.id}_summary`, lang, text: answer.spoken, shown: answer.shown };
    });
  });
}
