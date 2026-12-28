/**
 * Speaks the explanation for T1, T3, L1 and L3 (synthetic) exactly as the app does, and
 * saves it in the public voice, with its text, under docs/audio-check/. Uses Sarvam credits.
 * The files are Opus (the app itself plays MP3).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { confirmDraft, draftFromRead } from "../lib/app/draft";
import { resultFor } from "../lib/app/result";
import { notesSpeech, resultSummary } from "../lib/rules/explanation";
import { PACE, speakPublic, TTS_MODEL, VOICE } from "../lib/sarvam/tts";

const AS_OF = "2026-12-25";
const DIR = "docs/audio-check";

async function one(id: string, read: any): Promise<string> {
  const confirmed = confirmDraft(draftFromRead(id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter", read), AS_OF);
  if (!confirmed.ok) throw new Error(`${id} could not be confirmed`);
  const worked = resultFor(confirmed.facts, AS_OF);
  if (!worked.ok) throw new Error(`${id} could not be worked out`);
  const { result } = worked;
  const [shown, spoken, notes] = [resultSummary(result, "shown"), resultSummary(result, "spoken"), notesSpeech(result)];
  if (!shown || !spoken) throw new Error(`${id} has no summary`);
  const save = async (name: string, text: string) => {
    writeFileSync(`${DIR}/public/${name}.ogg`, await speakPublic(text, "opus"));
    return `Audio: [public](public/${name}.ogg)`;
  };
  return [
    `## ${id}`, "", `Summary. ${await save(id, spoken)}`, "", `Shown: ${shown}`, "", `Spoken: ${spoken}`, "",
    ...(notes ? [`Things to know. ${await save(`${id}_notes`, notes)}`, "", `Spoken: ${notes}`, ""] : []),
  ].join("\n");
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")).documents;
  const documents = { ...read("m00_photographed_extract"), ...read("letters_extract") };
  mkdirSync(`${DIR}/public`, { recursive: true });
  const parts = await Promise.all(["T1", "T3", "L1", "L3"].map((id) => one(id, documents[id])));
  const text = [
    "# Audio check", "",
    `Synthetic documents only, as of 25 December 2026. Made with \`npm run audio:check\`: public voice \`${TTS_MODEL}\` with \`${VOICE}\` at pace ${PACE.public}.`, "", ...parts,
  ].join("\n");
  writeFileSync(`${DIR}/README.md`, text);
  console.log(text);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the audio check failed");
  process.exitCode = 1;
});
