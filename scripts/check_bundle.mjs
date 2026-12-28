// After `next build`: fails if a browser file names or holds a key or calls Sarvam directly, if any
// built file holds a key's value, or if the build has an image that is not one from data/samples/ or one of the app's own.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { APP_IMAGES, sha256 } from "./check_files.mjs";
import { sniff } from "./image_meta.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const names = ["SARVAM_API_KEY", "SARVAM_TTS_MODEL", "SARVAM_TTS_VOICE", "SARVAM_AGENT_API_KEY", "AGENT_TOOL_TOKEN"];
const demoOnly = process.env.DEMO_ONLY?.trim().toLowerCase() === "true";
if (!process.env.SARVAM_API_KEY && !demoOnly) { console.error("check_bundle: SARVAM_API_KEY is not set, so its value cannot be looked for"); process.exit(1); }
for (const n of names) if (!process.env[n]) console.log(`check_bundle: ${n} is empty, so only its name is looked for`);
if (!existsSync(".next/static")) { console.error("check_bundle: run next build first"); process.exit(1); }

const values = names.filter((n) => process.env[n]).map((n) => [`the value of ${n}`, process.env[n]]);
const forBrowsers = [...names.map((n) => [`the name ${n}`, n]), ["Sarvam's address", "api.sarvam.ai"], ["the key header", "api-subscription-key"]];
const list = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : []);
const under = (file, ...dirs) => dirs.some((d) => file.startsWith(join(...d.split("/")) + sep));
// Server code may name the key; what is sent to browsers may not.
const sent = (file) => under(file, ".next/static", "public") || (under(file, ".next/server/app") && /\.(html|rsc|body|meta)$/.test(file));
const samples = new Set([...list("data/samples"), ...APP_IMAGES.filter((f) => existsSync(f))].map((f) => sha256(readFileSync(f))));

// The cache and the dev server's files are never deployed.
const files = [...list(".next"), ...list("public")].filter((f) => !under(f, ".next/cache", ".next/dev"));
let [bad, images] = [0, 0];
const report = (file, what) => { bad++; console.error(`check_bundle: ${file} ${what}`); };
for (const file of files) {
  const bytes = readFileSync(file);
  const text = bytes.toString("latin1");
  for (const [label, needle] of sent(file) ? [...values, ...forBrowsers] : values) if (text.includes(needle)) report(file, `contains ${label}`);
  if (sniff(bytes) || /\.(png|jpe?g|gif|webp|avif|hei[cf]|bmp|tiff?|pdf|svg|ico)$/i.test(file)) {
    images++;
    if (!samples.has(sha256(bytes))) report(file, "is an image that is not in data/samples/");
  }
}
console.log(`check_bundle: ${files.length} built files checked, ${files.filter(sent).length} of them for browsers, ${images} images, ${bad} problems`);
process.exit(bad ? 1 : 0);
