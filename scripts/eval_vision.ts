/** M00: reads every test document with both Sarvam paths, scores them and prints the decision. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SarvamError } from "../lib/sarvam/client";
import { readDocument, type Page } from "../lib/sarvam/vision";
import {
  PATHS, allRight, decide, expectedScores, kindOf, median, ruleResult, score, type PathName, type Row, type SetName, type Truth,
} from "./eval_score";

const CONCURRENCY = 4; // stays far below 30 Extract jobs a minute
const ROWS_FILE = "private/m00-rows.json"; // scores from earlier runs, so sets can be run one at a time

/** Known faults of single photos, shown beside their results. */
const PHOTO_LIMITS: Record<string, string> = {
  T3: "T3_back.jpg is very blurry, so its interest rule result is a photo problem, not a Vision miss",
  L3: "The header is cut off in L3.jpg, so a missing lender name is not a misread",
};

/**
 * --photos=DIR scores another copy of the photographed set, such as one shrunk by the app, with
 * Extract only, which is what the app calls. It only prints: the M00 results are left alone.
 */
const PHOTOS = process.argv.find((a) => a.startsWith("--photos="))?.slice(9);

interface Task { set: SetName; label: string; truth: Truth; pages: string[]; path: PathName }

function loadTruth(file: string): Truth[] {
  return (JSON.parse(readFileSync(file, "utf8")) as { documents: Truth[] }).documents;
}

/** Finds each document's files by name, whatever the image extension. Null if any is missing. */
function findPages(dir: string, truth: Truth): string[] | null {
  const present = existsSync(dir) ? readdirSync(dir) : [];
  const stem = (f: string) => f.replace(/\.[^.]+$/, "").toLowerCase();
  // A one-page document may be named by its id alone, such as L1.jpg for L1_letter.png.
  const named = (f: string, want: string) =>
    stem(f) === stem(want) || (truth.files.length === 1 && stem(f) === truth.id.toLowerCase());
  const paths = truth.files.map((want) => present.find((f) => named(f, want) && /\.(png|jpe?g)$/i.test(f)));
  return paths.every((p) => p !== undefined) ? paths.map((p) => join(dir, p!)) : null;
}

const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

function toPage(file: string, index: number): Page {
  const png = /\.png$/i.test(file);
  // A neutral name: a real file's own name could identify someone.
  return {
    filename: `page${index + 1}.${png ? "png" : "jpg"}`,
    type: png ? "image/png" : "image/jpeg",
    bytes: new Uint8Array(readFileSync(file)),
  };
}

async function run(task: Task): Promise<Row> {
  const kind = kindOf(task.truth);
  const started = performance.now();
  const base = { set: task.set, id: task.label, kind, path: task.path };
  try {
    const result = await readDocument(kind, task.pages.map(toPage), task.path);
    const dir = PHOTOS ? `${PHOTOS}/results` : task.set === "real" ? "private/m00-real" : `private/m00-synthetic/${task.set}`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${task.label}.${task.path.replace("+", "-")}.json`), JSON.stringify(result, null, 2));
    const rule = "interest_rule" in result.document ? ruleResult(task.truth, result.document) : null;
    return { ...base, scores: score(task.truth, result.document), rule, seconds: result.seconds, error: null };
  } catch (error) {
    const message = error instanceof SarvamError ? error.message : `unexpected ${error instanceof Error ? error.name : "error"}`;
    return { ...base, scores: expectedScores(task.truth), rule: null, seconds: (performance.now() - started) / 1000, error: message };
  }
}

const cell = (text: string) => text.replaceAll("|", "\\|").replace(/\s+/g, " ");

function report(rows: Row[], notes: string[]): string {
  const out = ["# M00 results: can Sarvam Vision read these documents?", "", `Run on ${new Date().toISOString()}.`, ""];
  const d = decide(rows);
  out.push(`**${d.verdict}**: ${d.reason}${d.path ? `. Winning path: ${d.path}` : ""}`, "", ...notes.map((n) => `- ${n}`), "");
  for (const set of ["clean", "photographed", "real"] as const) {
    const list = rows.filter((r) => r.set === set);
    if (list.length === 0) continue;
    out.push(`## ${set[0]!.toUpperCase()}${set.slice(1)}`, "");
    out.push("| Document | Path | Principal | Date | Rate or slabs | Interest rule on back (not scored) | Seconds | Expected vs read, where wrong |");
    out.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const r of list) {
      const marks = r.scores.map((s) => (s.right ? "right" : "**wrong**")).join(" | ");
      const wrong = r.scores.filter((s) => !s.right).map((s) => `${s.field}: expected ${s.expected}, read ${s.read}`).join("; ");
      const detail = r.error ?? (set === "real" ? (wrong ? "values kept private" : "") : wrong);
      out.push(`| ${r.id} | ${r.path} | ${marks} | ${set === "real" ? "" : cell(r.rule ?? "")} | ${r.seconds.toFixed(1)} | ${cell(detail)} |`);
    }
    out.push("");
    if (set === "photographed") for (const [id, limit] of Object.entries(PHOTO_LIMITS)) out.push(`- ${id}: ${limit}.`);
    if (set === "photographed") out.push("");
  }
  out.push("## Speed and misreads by path", "", "| Set | Path | All right | Median s | Slowest s | Wrong by field |", "| --- | --- | --- | --- | --- | --- |");
  for (const set of ["clean", "photographed", "real"] as const) {
    for (const path of PATHS) {
      const list = rows.filter((r) => r.path === path && r.set === set);
      if (list.length === 0) continue;
      const wrong = new Map<string, number>();
      for (const r of list) for (const s of r.scores) if (!s.right) wrong.set(s.field, (wrong.get(s.field) ?? 0) + 1);
      const misses = [...wrong].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f} ${n}`).join(", ") || "none";
      const times = list.map((r) => r.seconds);
      out.push(`| ${set} | ${path} | ${list.filter(allRight).length}/${list.length} | ${median(times)!.toFixed(1)} | ${Math.max(...times).toFixed(1)} | ${misses} |`);
    }
  }
  return out.join("\n") + "\n";
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  if (!process.env.SARVAM_API_KEY) throw new Error("SARVAM_API_KEY is not set. Put it in .env.local.");
  const tasks: Task[] = [];
  const notes: string[] = [`${CONCURRENCY} documents were read at a time. Times include upload and polling every 2 s.`,
    "The photographed set is phone photos of a laptop screen showing the synthetic documents, not of printed paper."];
  const add = (set: SetName, truth: Truth, label: string, pages: string[]) => {
    for (const path of PATHS) tasks.push({ set, label, truth, pages, path });
  };
  for (const truth of loadTruth("data/samples/testset/answer_key.json")) {
    const clean = findPages("data/samples/testset/images", truth);
    const photo = findPages(PHOTOS ?? "data/samples/photos", truth);
    if (clean) add("clean", truth, truth.id, clean);
    else notes.push(`${truth.id}: clean image missing`);
    if (!photo) notes.push(`${truth.id}: photo missing`);
    else if (clean && photo.some((p) => clean.some((c) => hash(p) === hash(c)))) {
      notes.push(`${truth.id}: the file in photos/ is the clean original, not a photo, so it was not counted`);
    } else add("photographed", truth, truth.id, photo);
  }
  if (existsSync("private/real/truth.json")) {
    loadTruth("private/real/truth.json").forEach((truth, i) => {
      const pages = findPages("private/real", truth);
      if (pages) add("real", truth, `real-${i + 1}`, pages);
      else notes.push(`real-${i + 1}: image missing`);
    });
  } else notes.push("No real documents were tested.");

  // Optional: --set=clean or --set=photographed runs one set and keeps the others' last results.
  const only = process.argv.find((a) => a.startsWith("--set="))?.slice(6);
  if (only) tasks.splice(0, tasks.length, ...tasks.filter((t) => t.set === only));
  if (PHOTOS) tasks.splice(0, tasks.length, ...tasks.filter((t) => t.set === "photographed" && t.path === "extract"));
  if (tasks.length === 0) throw new Error("there is nothing to run");
  const kept: Row[] = only && existsSync(ROWS_FILE)
    ? (JSON.parse(readFileSync(ROWS_FILE, "utf8")) as Row[]).filter((r) => r.set !== only)
    : [];
  const fresh: Row[] = new Array(tasks.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < tasks.length) {
        const i = next++;
        const row = await run(tasks[i]!);
        fresh[i] = row;
        console.log(`${row.set} ${row.id} ${row.path}: ${row.error ?? (allRight(row) ? "all right" : "some wrong")}, ${row.seconds.toFixed(1)} s`);
      }
    }),
  );
  if (PHOTOS) {
    for (const row of fresh) for (const s of row.scores) if (!s.right) console.log(`${row.id} ${s.field}: expected ${s.expected}, read ${s.read}`);
    const tally = (kind: Row["kind"]) => {
      const list = fresh.filter((r) => r.kind === kind);
      return `${list.filter(allRight).length}/${list.length}`;
    };
    console.log(`\n${PHOTOS}: ${tally("pawn_ticket")} tickets, ${tally("gold_loan_letter")} letters, median ${median(fresh.map((r) => r.seconds))!.toFixed(1)} s`);
    return;
  }
  const rows = [...kept, ...fresh];
  writeFileSync(ROWS_FILE, JSON.stringify(rows, null, 2));
  writeFileSync("docs/m00-results.md", report(rows, notes));
  const d = decide(rows);
  console.log(`\nDECISION: ${d.verdict}: ${d.reason}${d.path ? ` (path: ${d.path})` : ""}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the evaluation failed");
  process.exitCode = 1;
});
