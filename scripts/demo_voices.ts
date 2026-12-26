/**
 * Saves the voice of sample answers in Hindi, Telugu and Kannada, in data/samples/demo/voice_other.json.
 * Audio for unchanged words is kept. Uses one Sarvam voice call for each new answer, and needs ffmpeg.
 * Name samples to do only those: `npm run demo:voices -- L1`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { TTS_MODEL, OTHER_VOICE, speakOther } from "../lib/sarvam/tts";
import { TRANSLATED } from "../lib/rules/translated";
import { otherTexts } from "./demo_texts";

const DIR = "data/samples/demo";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const only = process.argv.slice(2);
  const before = JSON.parse(readFileSync(`${DIR}/voice_other.json`, "utf8")).files as Record<string, string>;
  const files: Record<string, string> = {};
  let calls = 0;
  await Promise.all(otherTexts().map(async ({ sample, name, lang, text }) => {
    const file = `${name}_${lang}.m4a`;
    const kept = before[text] === file && existsSync(`${DIR}/${file}`);
    if (!kept && only.length > 0 && !only.includes(sample)) return;
    if (!kept) {
      calls++;
      const mp3 = await speakOther(text, lang);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", `${DIR}/${file}`], { input: mp3 });
    }
    files[text] = file;
  }));
  const ordered = Object.fromEntries(Object.entries(files).sort(([, a], [, b]) => (a < b ? -1 : 1)));
  writeFileSync(`${DIR}/voice_other.json`, JSON.stringify({ note: `Spoken by ${TTS_MODEL}, voices ${TRANSLATED.map((l) => OTHER_VOICE[l]).join(", ")}.`, files: ordered }, null, 1) + "\n");
  console.log(`${Object.keys(files).length} saved, ${calls} voice calls`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the voices could not be made");
  process.exitCode = 1;
});
