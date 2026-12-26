import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, test } from "vitest";
// Private-looking values are put together at run time so this file passes the check itself.
import { APP_IMAGES, checkFile, checkText, nameMatcher, readList, sha256 } from "../scripts/check_files.mjs";
import { hasMetadata, jpegOrientation, stripMetadata } from "../scripts/image_meta.mjs";

const mobile = "98" + "7654" + "3210";
const text = (s: string, ctx = {}) => checkText("a.txt", s, ctx);

describe("text", () => {
  test.each([mobile, `+91 ${mobile}`, `0${mobile}`, `91${mobile}`, `${mobile.slice(0, 5)} ${mobile.slice(5)}`, `ph:${mobile}.`])(
    "blocks mobile %#", (s) => expect(text(s).join()).toMatch(/mobile/));
  test.each(["1234" + "5678" + "9012", ["1234", "5678", "9012"].join(" ")])("blocks 12 digits %#", (s) =>
    expect(text(s).join()).toMatch(/12-digit/));
  test("blocks secrets", () => {
    expect(text(`k = "${"aB3".repeat(12)}"`).join()).toMatch(/token/);
    expect(text(`sk_${"a1b2".repeat(6)}`).join()).toMatch(/token/);
    expect(text("ab12".repeat(10)).join()).toMatch(/token/);
    expect(text("x my-key y", { secrets: ["my-key"] }).join()).toMatch(/environment/);
  });
  test("an India Code file link is allowed only in laws.json, and only the link", () => {
    const id = ["a1b2c3d4", "a1b2", "a1b2", "a1b2", "a1b2c3d4e5f6"].join("-");
    const link = `https://indiacode.gov.in/server/api/core/bitstreams/${id}/content`;
    expect(checkText("data/laws.json", link)).toEqual([]);
    expect(checkText("data/laws.json", id).join()).toMatch(/token/);
    expect(text(link).join()).toMatch(/token/);
  });
  test("allows ordinary text", () => {
    for (const s of ["00000 00001", "2026-12-25T00:00:00Z", "GL/TEST/2026/04418", "https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/how-to/extract", "5876543210"])
      expect(text(s)).toEqual([]);
  });
  test("names: whole Latin words, Tamil with endings", () => {
    const has = nameMatcher(readList("# note\nRam Kumar\r\nமணி\n\n"));
    expect([has("Mr RAM  KUMAR,"), has("மணியின் கடன்"), has("Program Kumar"), has("Ram Kumaran"), has("note")]).toEqual([true, true, false, false, false]);
  });
});

describe("images", () => {
  const photo = () => sharp({ create: { width: 40, height: 20, channels: 3, background: "red" } });
  const exif = { IFD0: { Make: "Phone" } };
  test("strips JPEG and PNG metadata but keeps the pixels", async () => {
    for (const buf of [await photo().withExif(exif).jpeg().toBuffer(), await photo().withExif(exif).jpeg({ progressive: true }).toBuffer(), await photo().withExif(exif).png().toBuffer()]) {
      expect(hasMetadata(buf)).toBe(true);
      const clean = stripMetadata(buf);
      expect(hasMetadata(clean)).toBe(false);
      expect((await sharp(clean).metadata()).exif).toBeUndefined();
      expect((await sharp(clean).raw().toBuffer()).equals(await sharp(buf).raw().toBuffer())).toBe(true);
    }
  });
  test("drops data hidden after the image", async () => {
    const clean = stripMetadata(await photo().jpeg().toBuffer());
    expect(hasMetadata(Buffer.concat([clean, Buffer.from("video")]))).toBe(true);
  });
  test("reads orientation", async () => {
    expect(jpegOrientation(await photo().withMetadata({ orientation: 6 }).jpeg().toBuffer())).toBe(6);
    expect(jpegOrientation(await photo().jpeg().toBuffer())).toBe(1);
  });
  test("a name is looked for in an .m4a's name, tags and extra data, but not in its sound", () => {
    const box = (type: string, data: string) => { const b = Buffer.alloc(8 + Buffer.byteLength(data)); b.writeUInt32BE(b.length, 0); b.write(type + data, 4); return b; };
    const clip = (sound: string, tag = "", end = "") => Buffer.concat([box("ftyp", "M4A "), box("moov", tag), box("mdat", sound), Buffer.from(end)]);
    const hasName = nameMatcher(["Zed"]);
    const why = (buf: Buffer, path = "data/samples/demo/x.m4a") => checkFile(path, buf, { hasName }).join();
    expect(why(clip("\u0001Zed\u0002"))).toBe("");
    for (const found of [clip("", " Zed "), clip("", "", " Zed "), Buffer.concat([clip(""), box("free", " Zed ")]), Buffer.from("\u0001Zed\u0002")]) expect(why(found)).toMatch(/denylist/);
    expect(why(clip(""), "data/samples/demo/Zed.m4a")).toMatch(/file name contains a name/);
    expect(why(clip("\u0001Zed\u0002"), "docs/x.ogg")).toMatch(/denylist/); // no other file is let off
    expect(checkFile("data/samples/demo/x.m4a", clip("my-secret-value"), { secrets: ["my-secret-value"] }).join()).toMatch(/secret/);
  });
  test("a short Latin name must be a whole word; a Tamil one may have an ending", () => {
    const has = nameMatcher(["Zed", "மணி"]);
    for (const yes of ["Zed", "to zed, please", "(ZED)", "மணி வந்தார்", "மணிக்கு"]) expect(has(yes), yes).toBe(true);
    for (const no of ["zeds", "amazed", "zed1", "கண்மணி"]) expect(has(no), no).toBe(false);
  });
  test("file rules", async () => {
    const good = stripMetadata(await photo().png().toBuffer());
    const dirty = await photo().withExif(exif).jpeg().toBuffer();
    const at = "data/samples/photos/x.png";
    const listed = (b: Buffer) => ({ manifests: [new Map([[at, sha256(b)]])] });
    expect(checkFile(at, good, listed(good))).toEqual([]);
    expect(checkFile(at, good).join()).toMatch(/not listed/);
    expect(checkFile(at, dirty, listed(dirty)).join()).toMatch(/EXIF/);
    expect(checkFile("public/x.png", good).join()).toMatch(/outside/);
    const MANIFEST = { manifests: [new Map<string, string>(JSON.parse(readFileSync("data/samples/MANIFEST.json", "utf8")).files.map((f: { path: string; sha256: string }) => [f.path, f.sha256]))] };
    for (const path of APP_IMAGES) {
      const image = readFileSync(path);
      expect(checkFile(path, image, MANIFEST), path).toEqual([]);
      expect(checkFile(path, image).join()).toMatch(/not listed/);
      expect(checkFile(path, good, MANIFEST).join()).toMatch(/not listed/);
      expect(checkFile(path.replace("app/", "app/x"), image, MANIFEST).join()).toMatch(/outside/);
    }
    const more = Buffer.concat([readFileSync("app/favicon.ico"), Buffer.from("more")]);
    expect(checkFile("app/favicon.ico", more, { manifests: [new Map([["app/favicon.ico", sha256(more)]])] }).join()).toMatch(/not an icon/);
    expect(checkFile("notes.txt", good).join()).toMatch(/outside/);
    expect(checkFile("a.pdf", Buffer.from("%PDF-1.7")).join()).toMatch(/outside/);
    expect(checkFile("scripts/image_meta.mjs", readFileSync("scripts/image_meta.mjs"))).toEqual([]);
    expect(checkFile("private/a.txt", Buffer.from("x")).join()).toMatch(/private/);
    expect(checkFile(".env.local", Buffer.from("x")).join()).toMatch(/\.env/);
    expect(checkFile("Adagu.env.local", Buffer.from("x")).join()).toMatch(/\.env/);
    expect(checkFile(".env.example", readFileSync(".env.example"))).toEqual([]);
  });
});
