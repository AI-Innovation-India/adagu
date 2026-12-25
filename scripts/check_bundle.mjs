// After `next build`: fails if anything the browser can download holds a key or calls Sarvam directly.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const DIRS = [".next/static", ".next/server/app", "public"];
const names = ["SARVAM_API_KEY", "SARVAM_TTS_MODEL"];
if (!process.env.SARVAM_API_KEY) { console.error("check_bundle: SARVAM_API_KEY is not set, so its value cannot be looked for"); process.exit(1); }
if (!process.env.SARVAM_TTS_MODEL) console.log("check_bundle: SARVAM_TTS_MODEL is empty, so only its name is looked for");
if (!existsSync(".next/static")) { console.error("check_bundle: run next build first"); process.exit(1); }

const needles = [
  ...names.flatMap((n) => [[`the name ${n}`, n], ...(process.env[n] ? [[`the value of ${n}`, process.env[n]]] : [])]),
  ["Sarvam's address", "api.sarvam.ai"], ["the key header", "api-subscription-key"],
];
// Server code is allowed to name the key; only what is sent to browsers counts.
const sent = (file) => !file.startsWith(join(".next", "server")) || /\.(html|rsc|body|meta)$/.test(file);
const files = DIRS.filter(existsSync)
  .flatMap((d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)))
  .filter(sent);
let bad = 0;
for (const file of files) {
  const text = readFileSync(file, "latin1");
  for (const [label, needle] of needles) if (text.includes(needle)) { bad++; console.error(`check_bundle: ${file} contains ${label}`); }
}
console.log(`check_bundle: ${files.length} browser files checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
