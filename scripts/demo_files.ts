/**
 * Makes data/samples/demo/: the saved readings, smaller copies of the photos (for L1, the whole page), and the voice for
 * every text a demo screen can speak. Audio for unchanged words is kept. Uses Sarvam credits for the voice, and needs ffmpeg.
 * Run `npm run samples` afterwards to list the photos in the manifest.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { speakPublic, TTS_MODEL, VOICE } from "../lib/sarvam/tts";

const DIR = "data/samples/demo";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")).documents as Record<string, unknown>;
  const { L1photo: _photo, ...letters } = read("letters_extract");
  const documents = { ...read("m00_photographed_extract"), ...letters };
  writeFileSync(`${DIR}/readings.json`, JSON.stringify({ note: "What Sarvam Extract returned for the synthetic documents: the tickets in M00, the letters on 2026-12-26. L1 is the whole page, read again later that day with two more questions; the others are photos. Otherwise not edited. The slab_rule of L2 and L3 is copied from what Sarvam read as page text from the same photos in M00, because their Extract readings were made before it was asked for.", documents }, null, 1) + "\n");
  for (const id of Object.keys(documents)) {
    for (const name of id.startsWith("T") ? [`${id}_front`, `${id}_back`] : [id]) {
      // L1's photo cuts off the terms, so its sample is the whole page, at the size the app sends, to keep the small print clear.
      const [from, size, quality] = name === "L1" ? ["testset/images/L1_letter.png", 1700, 80] : [`photos/${name}.jpg`, 1400, 72];
      await sharp(`data/samples/${from}`).resize({ width: size, height: size, fit: "inside" }).jpeg({ quality }).toFile(`${DIR}/${name}.jpg`);
    }
  }
  const { demoTexts } = await import("./demo_texts"); // needs readings.json
  const before = JSON.parse(readFileSync(`${DIR}/voice.json`, "utf8")).files as Record<string, string>;
  const voice: Record<string, string> = {};
  let made = 0;
  for (const [name, text] of demoTexts()) {
    voice[text] = `${name}.m4a`;
    if (before[text] === voice[text] && existsSync(`${DIR}/${name}.m4a`)) continue; // the same words, already spoken
    const mp3 = await speakPublic(text);
    made++;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", `${DIR}/${name}.m4a`], { input: mp3 });
  }
  writeFileSync(`${DIR}/voice.json`, JSON.stringify({ note: `Spoken by ${TTS_MODEL}, voice ${VOICE.public}.`, files: voice }, null, 1) + "\n");
  console.log(`${Object.keys(voice).length} voice files, ${made} voice calls`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the demo files could not be made");
  process.exitCode = 1;
});
