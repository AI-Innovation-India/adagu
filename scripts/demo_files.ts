/**
 * Makes data/samples/demo/: the saved readings, smaller copies of the photos, and the voice for
 * every text a demo screen can speak. Uses Sarvam credits for the voice, and needs ffmpeg.
 * Run `npm run samples` afterwards to list the photos in the manifest.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { speakPublic, TTS_MODEL, VOICE } from "../lib/sarvam/tts";

const DIR = "data/samples/demo";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { documents } = JSON.parse(readFileSync("tests/fixtures/m00_photographed_extract.json", "utf8"));
  writeFileSync(`${DIR}/readings.json`, JSON.stringify({ note: "What Sarvam Extract returned for the synthetic photos in M00. Not edited.", documents }, null, 1) + "\n");
  for (const id of Object.keys(documents)) {
    for (const name of id.startsWith("T") ? [`${id}_front`, `${id}_back`] : [id]) {
      await sharp(`data/samples/photos/${name}.jpg`).resize({ width: 1400, height: 1400, fit: "inside" }).jpeg({ quality: 72 }).toFile(`${DIR}/${name}.jpg`);
    }
  }
  const { demoTexts } = await import("./demo_texts"); // needs readings.json
  const voice: Record<string, string> = {};
  for (const [name, text] of demoTexts()) {
    const mp3 = await speakPublic(text);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", `${DIR}/${name}.m4a`], { input: mp3 });
    voice[text] = `${name}.m4a`;
  }
  writeFileSync(`${DIR}/voice.json`, JSON.stringify({ note: `Spoken by ${TTS_MODEL}, voice ${VOICE.public}.`, files: voice }, null, 1) + "\n");
  console.log(`${Object.keys(voice).length} voice files`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the demo files could not be made");
  process.exitCode = 1;
});
