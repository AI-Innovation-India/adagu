// File checks for scripts/check_private. Reads git's pre-push lines on stdin and checks
// the tracked files plus every file version and message in the commits being pushed.
// Says which file is blocked and why, never the private text itself. Any error blocks.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { hasMetadata, isCleanIco, sniff } from "./image_meta.mjs";

const SAMPLES = "data/samples/";
const MANIFEST = "data/samples/MANIFEST.json";
/** The only images allowed outside data/samples/: where Next.js looks for the icons and the share image. */
export const APP_IMAGES = ["app/apple-icon.png", "app/favicon.ico", "app/icon.png", "app/opengraph-image.png"];
const MEDIA_EXT = /\.(png|ico|jpe?g|jfif|gif|webp|tiff?|bmp|hei[cf]|avif|svg|pdf)$/i;
const SVG = /\.svg$/i;

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

const TEXT_RULES = [
  ["contains a 10-digit Indian mobile number", /(?<!\d)(?:[6-9]\d{9}|[6-9]\d{4}[ -]\d{5})(?!\d)/],
  ["contains a mobile number with a country or trunk prefix", /(?<!\d)(?:\+?91[ -]?|0)[6-9]\d{4}[ -]?\d{5}(?!\d)/],
  ["contains a 12-digit number", /(?<!\d)(?:\d{12}|\d{4}([ -])\d{4}\1\d{4})(?!\d)/],
];
const KNOWN_TOKEN = /\b(?:sk[_-]|gh[pousr]_|github_pat_|xox[abpr]-|AKIA|AIza)[A-Za-z0-9_-]{12,}/;

function looksSecret(text) {
  if (KNOWN_TOKEN.test(text)) return true;
  for (const [run] of text.matchAll(/[A-Za-z0-9_-]{32,}/g)) {
    if (/^[0-9a-f-]+$/i.test(run) && /\d/.test(run) && /[a-f]/i.test(run)) return true;
    if (/\d/.test(run) && /[a-z]/.test(run) && /[A-Z]/.test(run)) return true;
  }
  return false;
}

const INDIA_CODE_FILE = /https:\/\/indiacode\.gov\.in\/server\/api\/core\/bitstreams\/[0-9a-f-]{36}\/content/g;

/** Remove long ids that are supposed to be there: npm integrity, manifest SHA-256s, India Code file links. */
function withoutKnownHashes(path, text) {
  if (path === "data/laws.json") return text.replace(INDIA_CODE_FILE, "");
  if (path === "package-lock.json") return text.replace(/"integrity": "sha(?:512|384|256|1)-[^"]*"/g, "");
  if (path === MANIFEST) return text.replace(/"sha256": "[0-9a-f]{64}"/g, "");
  return text;
}

export function nameMatcher(names) {
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const patterns = names.map((name) => {
    // A Latin name must be a whole word, or a short one would be found inside many others.
    // Tamil adds case endings to names, however short, so a Tamil name may go on after its start.
    const end = /^[\p{Script=Latin}\s.'-]+$/u.test(name) ? "(?![\\p{L}\\p{M}\\p{N}])" : "";
    return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(name.normalize("NFC"))}${end}`, "iu");
  });
  return (text) => patterns.some((p) => p.test(text.normalize("NFC")));
}

export function readList(text) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
}

export function checkText(path, text, { secrets = [], hasName = () => false } = {}) {
  const problems = [];
  const visible = withoutKnownHashes(path, text);
  if (secrets.some((s) => text.includes(s))) problems.push("contains a secret value from the environment");
  if (looksSecret(visible)) problems.push("contains a long secret-looking token");
  for (const [reason, re] of TEXT_RULES) if (re.test(visible)) problems.push(reason);
  if (hasName(text)) problems.push("contains a name from private/denylist.txt");
  return problems;
}

/**
 * An .m4a without its compressed sound, where a short name can turn up by chance. Everything else
 * stays: tags, and any data before, between or after the parts. A file that is not laid out as an
 * .m4a should be comes back whole.
 */
export function withoutSound(buf) {
  const kept = [];
  let at = 0;
  while (at < buf.length) {
    if (at + 8 > buf.length) return buf;
    const size = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    if (size < 8 || at + size > buf.length || (at === 0 && type !== "ftyp")) return buf;
    kept.push(type === "mdat" ? buf.subarray(at, at + 8) : buf.subarray(at, at + size));
    at += size;
  }
  return Buffer.concat(kept);
}

/** @returns {string[]} reasons this file must not be pushed */
export function checkFile(path, buf, ctx = {}) {
  const problems = [];
  if (/(^|\/)private\//i.test(path)) problems.push("is under private/");
  const base = path.split("/").pop();
  if (/\.env($|\.)/i.test(base) && base !== ".env.example") problems.push("is a .env file");
  problems.push(...checkText("", path, ctx).map((p) => `file name ${p}`));

  const kind = sniff(buf);
  if (kind || MEDIA_EXT.test(path)) {
    if (!path.startsWith(SAMPLES) && !APP_IMAGES.includes(path)) problems.push("is an image or PDF outside data/samples/");
    else {
      const listed = (ctx.manifests ?? []).some((m) => m.get(path) === sha256(buf));
      if (!listed) problems.push("is not listed with this SHA-256 in data/samples/MANIFEST.json");
      if (path === "app/favicon.ico") {
        if (!isCleanIco(buf)) problems.push("is not an icon with one PNG and no metadata");
      } else if (kind === "png" || kind === "jpeg") {
        let dirty = true;
        try { dirty = hasMetadata(buf); } catch { /* unreadable: treat as dirty */ }
        if (dirty) problems.push("still has EXIF or other metadata");
      } else if (kind !== "pdf") problems.push("is not a PNG, JPEG or PDF, so its metadata cannot be checked");
    }
    if (!SVG.test(path)) return problems;
  }
  if (/\.m4a$/i.test(path)) {
    // Only the search for names leaves the sound out. What each clip says is searched in the .json files.
    problems.push(...checkText(path, buf.toString("utf8"), { ...ctx, hasName: () => false }));
    if (ctx.hasName?.(withoutSound(buf).toString("utf8"))) problems.push("contains a name from private/denylist.txt");
    return problems;
  }
  problems.push(...checkText(path, buf.toString("utf8"), ctx));
  return problems;
}

export function parseManifest(text) {
  return new Map(JSON.parse(text).files.map((f) => [f.path, f.sha256]));
}

// ---- git side ----

const git = (args, input) =>
  execFileSync("git", args, { input, maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "ignore"] });
const lines = (buf) => buf.toString("utf8").split("\n").filter(Boolean);

function readBlobs(oids) {
  const found = new Map();
  if (oids.length === 0) return found;
  const out = git(["cat-file", "--batch"], oids.join("\n") + "\n");
  let at = 0;
  for (const oid of oids) {
    const eol = out.indexOf(10, at);
    const [, type, size] = out.toString("latin1", at, eol).split(" ");
    if (type !== "blob") throw new Error("git object is missing");
    found.set(oid, out.subarray(eol + 1, eol + 1 + Number(size)));
    at = eol + 1 + Number(size) + 1;
  }
  return found;
}

function envSecrets() {
  const values = [process.env.SARVAM_API_KEY, process.env.SARVAM_TTS_MODEL, process.env.SARVAM_TTS_VOICE];
  if (existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?SARVAM_(?:API_KEY|TTS_MODEL|TTS_VOICE)\s*=\s*(.*?)\s*$/);
      if (m) values.push(m[1].replace(/^(["'])(.*)\1$/, "$2"));
    }
  }
  return values.filter((v) => v && v.length >= 6);
}

function manifestAt(ref) {
  try {
    return [parseManifest(git(["show", `${ref}:${MANIFEST}`]).toString("utf8"))];
  } catch {
    return []; // none there: every image is then reported as unlisted
  }
}

function main() {
  const stdin = process.stdin.isTTY ? "" : readFileSync(0, "utf8");
  if (!existsSync("private/denylist.txt")) throw new Error("private/denylist.txt is missing (it may be empty)");
  const names = readList(readFileSync("private/denylist.txt", "utf8"));
  if (names.length === 0) console.error("check_private: note: private/denylist.txt has no names yet");
  const base = { secrets: envSecrets(), hasName: nameMatcher(names) };
  let blocked = false;
  const report = (where, path, problems) => {
    if (problems.length === 0) return;
    blocked = true;
    const shown = checkText("", path, base).length ? "(file name hidden)" : path;
    for (const p of problems) console.error(`check_private: BLOCKED: ${where}: ${shown}: ${p}`);
  };

  const entries = [];
  for (const row of git(["ls-files", "-s", "-z"]).toString("utf8").split("\0").filter(Boolean)) {
    const [meta, path] = row.split("\t");
    entries.push({ where: "staged", path, oid: meta.split(" ")[1], manifests: ":" });
  }
  for (const push of lines(Buffer.from(stdin))) {
    const [, local, , remote] = push.split(" ");
    if (/^0+$/.test(local)) continue;
    const range = [local];
    if (!/^0+$/.test(remote)) {
      try { git(["cat-file", "-e", remote]); range.push(`^${remote}`); } catch { /* unknown: check everything */ }
    }
    for (const commit of lines(git(["rev-list", ...range]))) {
      const where = `commit ${commit.slice(0, 10)}`;
      report(where, "commit message", checkText("", git(["log", "-1", "--format=%B", commit]).toString("utf8"), base));
      const raw = git(["diff-tree", "-r", "-m", "--root", "--no-commit-id", "--no-renames", "--no-abbrev", "-z", commit]);
      const parts = raw.toString("utf8").split("\0").filter(Boolean);
      for (let i = 0; i < parts.length; i += 2) {
        const [, , , oid, status] = parts[i].split(" ");
        if (status !== "D") entries.push({ where, path: parts[i + 1], oid, manifests: commit, tip: local });
      }
    }
  }
  const cache = new Map();
  const manifests = (ref) => cache.get(ref) ?? cache.set(ref, manifestAt(ref === ":" ? "" : ref)).get(ref);
  const blobs = readBlobs([...new Set(entries.map((e) => e.oid))]);
  const seen = new Set();
  for (const e of entries) {
    const key = `${e.where}\0${e.path}\0${e.oid}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = [...manifests(e.manifests), ...(e.tip ? manifests(e.tip) : [])];
    report(e.where, e.path, checkFile(e.path, blobs.get(e.oid), { ...base, manifests: list }));
  }
  return blocked ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main();
  } catch (error) {
    const reason = /private\/denylist/.test(error?.message) ? error.message : "the file checks could not run";
    console.error(`check_private: BLOCKED: ${reason}`);
    process.exitCode = 1;
  }
}
