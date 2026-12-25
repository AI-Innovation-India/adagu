/**
 * Words and speaks the explanation for T1, T3, L1 and L3 (synthetic) exactly as the app does, and
 * saves it in both voices, with its text, under docs/audio-check/. Uses Sarvam credits.
 * The files are Opus (the app itself plays MP3).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { confirmDraft, draftFromRead } from "../lib/app/draft";
import { readExplainRequest, wordExplanation } from "../lib/app/explain";
import { resultFor } from "../lib/app/result";
import { explainBody, explanationFor, fillIn } from "../lib/rules/explanation";
import { PACE, speakPreview, speakPublic, TTS_MODEL, VOICE } from "../lib/sarvam/tts";

const AS_OF = "2026-12-25";
const DIR = "docs/audio-check";

async function one(id: string, read: any): Promise<string> {
  const confirmed = confirmDraft(draftFromRead(id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter", read), AS_OF);
  if (!confirmed.ok) throw new Error(`${id} could not be confirmed`);
  const worked = resultFor(confirmed.facts, AS_OF);
  const explanation = worked.ok ? explanationFor(worked.result) : null;
  if (!explanation) throw new Error(`${id} has no explanation`);
  const { sentences, source, why } = await wordExplanation(readExplainRequest(explainBody(explanation))!);
  const spoken = fillIn(sentences, explanation, "spoken");
  // Each voice is asked for directly, so a fallback can never be saved as the preview voice.
  const [preview, publicVoice] = await Promise.all([speakPreview(spoken, "opus"), speakPublic(spoken, "opus")]);
  if (!preview) throw new Error("no preview TTS model is set");
  writeFileSync(`${DIR}/preview/${id}.ogg`, preview);
  writeFileSync(`${DIR}/public/${id}.ogg`, publicVoice);
  return [
    `## ${id}`, "", `Case \`${explanation.case}\`, wording from the ${source}${why ? ` (model text not used: ${why})` : ""}. Audio: [public](public/${id}.ogg), [preview](preview/${id}.ogg)`, "",
    `Shown: ${fillIn(sentences, explanation, "shown")}`, "", `Spoken: ${spoken}`, "",
  ].join("\n");
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { documents } = JSON.parse(readFileSync("tests/fixtures/m00_photographed_extract.json", "utf8"));
  for (const path of ["public", "preview"]) mkdirSync(`${DIR}/${path}`, { recursive: true });
  const parts = await Promise.all(["T1", "T3", "L1", "L3"].map((id) => one(id, documents[id])));
  const text = [
    "# Audio check", "",
    `Synthetic documents only, as of 25 December 2026. Made with \`npm run audio:check\`: public voice \`${TTS_MODEL}\` with \`${VOICE.public}\`, preview voice with \`${VOICE.preview}\`, pace ${PACE}.`, "", ...parts,
  ].join("\n");
  writeFileSync(`${DIR}/README.md`, text);
  console.log(text);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the audio check failed");
  process.exitCode = 1;
});
