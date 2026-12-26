// Strips metadata from every image in data/samples/ in place, then writes MANIFEST.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { sha256 } from "./check_files.mjs";
import { jpegOrientation, sniff, stripMetadata } from "./image_meta.mjs";

const ROOT = "data/samples";
const images = readdirSync(ROOT, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && !/\.(json|md|m4a)$/i.test(e.name) && e.name !== ".gitkeep")
  .map((e) => `${e.parentPath.replaceAll("\\", "/")}/${e.name}`)
  .sort();

const files = [];
const originals = new Map();
let stripped = 0;
for (const path of images.sort((a, b) => Number(a.includes("/photos/")) - Number(b.includes("/photos/")))) {
  let buf = readFileSync(path);
  const kind = sniff(buf);
  if (kind !== "png" && kind !== "jpeg") throw new Error(`${path}: export it as JPEG or PNG first`);
  if (jpegOrientation(buf) !== 1) {
    // Without its EXIF the photo would show sideways, so turn the pixels upright first.
    const { default: sharp } = await import("sharp");
    buf = await sharp(buf).rotate().jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
  }
  const clean = stripMetadata(buf);
  if (!clean.equals(readFileSync(path))) {
    writeFileSync(path, clean);
    stripped += 1;
  }
  const hash = sha256(clean);
  if (path.includes("/photos/") && originals.has(hash)) {
    console.warn(`NOT A PHOTO: ${path} is identical to ${originals.get(hash)}; left out of the manifest`);
    continue;
  }
  originals.set(hash, path);
  files.push({ path, sha256: hash });
}
files.sort((a, b) => (a.path < b.path ? -1 : 1));
writeFileSync(`${ROOT}/MANIFEST.json`, JSON.stringify({ note: "Synthetic test documents, and the app's own icon and share image. Metadata stripped.", files }, null, 2) + "\n");
console.log(`${images.length} images, ${stripped} had metadata removed, ${files.length} listed in MANIFEST.json`);
