import { demoTickets } from "../lib/app/demo";
import { DEMO_DATE } from "../lib/app/demo_date";
import { demoWords } from "../lib/app/demo_words";
import { homeCard } from "../lib/app/home";
import { cardSpeech, notesSpeech, resultSummary } from "../lib/rules/explanation";

/** Every text the demo screens can speak, by file name. */
export function demoTexts(): [name: string, text: string][] {
  return demoTickets().flatMap((ticket) => {
    const { result } = homeCard(ticket, DEMO_DATE);
    if (!result) throw new Error(`${ticket.id} could not be worked out`);
    const all = [["summary", resultSummary(result, "spoken")], ["card", cardSpeech(result)], ["notes", notesSpeech(result)]] as const;
    return all.flatMap(([what, text]) => (text ? [[`${ticket.id}_${what}`, demoWords(text, "spoken")] as [string, string]] : []));
  });
}
