// Removes EXIF and other metadata from PNG and JPEG files without touching the pixels.
// An image counts as clean when stripMetadata() has nothing left to remove.

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KEEP = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "pHYs", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "cICP",
]);

/** @param {Buffer} buf @returns {"png" | "jpeg" | "pdf" | "other-image" | null} */
export function sniff(buf) {
  if (buf.subarray(0, 8).equals(PNG_SIG)) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (/%PDF-\d/.test(buf.toString("latin1", 0, 1024))) return "pdf";
  const head = buf.subarray(0, 12).toString("latin1");
  if (/^GIF8/.test(head) || /^(II\*\0|MM\0\*)/.test(head)) return "other-image";
  if (/^RIFF[\s\S]{4}WEBP/.test(head)) return "other-image";
  if (/^[\s\S]{4}ftyp(hei|hev|mif|msf|avi)/.test(head)) return "other-image";
  return null;
}

function stripPng(buf) {
  const out = [PNG_SIG];
  let at = 8;
  while (at < buf.length) {
    if (at + 12 > buf.length) throw new Error("truncated PNG");
    const end = at + 12 + buf.readUInt32BE(at);
    if (end > buf.length) throw new Error("truncated PNG");
    const type = buf.toString("latin1", at + 4, at + 8);
    if (PNG_KEEP.has(type)) out.push(buf.subarray(at, end));
    at = end;
    if (type === "IEND") return Buffer.concat(out); // drops anything appended after the image
  }
  throw new Error("PNG has no end marker");
}

function stripJpeg(buf) {
  const out = [buf.subarray(0, 2)];
  let at = 2;
  while (at < buf.length) {
    if (buf[at] !== 0xff) throw new Error("unexpected data in JPEG");
    if (buf[at + 1] === 0xff) { at += 1; continue; } // fill byte
    const marker = buf[at + 1];
    if (marker === 0xd9) {
      out.push(buf.subarray(at, at + 2));
      return Buffer.concat(out); // drops anything appended, such as a motion-photo video
    }
    if (at + 4 > buf.length) break;
    let end = at + 2 + buf.readUInt16BE(at + 2);
    const segment = buf.subarray(at, end);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keepApp =
      marker === 0xe0 || // JFIF
      marker === 0xee || // Adobe colour transform
      (marker === 0xe2 && segment.toString("latin1", 4, 15) === "ICC_PROFILE");
    if (marker === 0xda) {
      // Compressed data runs until a marker that is not a stuffed byte or restart marker.
      while (end < buf.length - 1) {
        const next = buf[end + 1];
        if (buf[end] === 0xff && next !== 0x00 && !(next >= 0xd0 && next <= 0xd7) && next !== 0xff) break;
        end += 1;
      }
    }
    if (marker !== 0xfe && (!isApp || keepApp)) out.push(buf.subarray(at, end));
    at = end;
  }
  throw new Error("JPEG has no end marker");
}

/** An .ico holding exactly one PNG and nothing else. @param {Buffer} png @param {number} size */
export function icoFrom(png, size) {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); // an icon, with one image
  head[6] = size; head[7] = size;
  head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}
/** True only for a file that icoFrom makes from a PNG without metadata. @param {Buffer} buf */
export function isCleanIco(buf) {
  const png = buf.subarray(22);
  return buf.length > 22 && sniff(png) === "png" && icoFrom(png, buf[6]).equals(buf) && !hasMetadata(png);
}

/** @param {Buffer} buf @returns {Buffer} */
export function stripMetadata(buf) {
  const kind = sniff(buf);
  if (kind === "png") return stripPng(buf);
  if (kind === "jpeg") return stripJpeg(buf);
  throw new Error("only PNG and JPEG are supported");
}

/** @param {Buffer} buf */
export function hasMetadata(buf) {
  return !stripMetadata(buf).equals(buf);
}

/** EXIF orientation 1-8, or 1 when absent. @param {Buffer} buf */
export function jpegOrientation(buf) {
  if (sniff(buf) !== "jpeg") return 1;
  let at = 2;
  while (at + 4 < buf.length && buf[at] === 0xff && buf[at + 1] !== 0xda) {
    const end = at + 2 + buf.readUInt16BE(at + 2);
    if (buf[at + 1] === 0xe1 && buf.toString("latin1", at + 4, at + 8) === "Exif") {
      const t = buf.subarray(at + 10, end);
      const le = t.toString("latin1", 0, 2) === "II";
      const u16 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
      const ifd = le ? t.readUInt32LE(4) : t.readUInt32BE(4);
      for (let i = 0; i < u16(ifd); i++) {
        const entry = ifd + 2 + i * 12;
        if (u16(entry) === 0x0112) return u16(entry + 8);
      }
    }
    at = end;
  }
  return 1;
}
