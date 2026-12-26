/**
 * Asks the test questions typed and spoken, through the app's own routes, and writes
 * docs/m07-questions.md. Uses Sarvam credits. The spoken ones are made once with the public voice,
 * given background noise and phone encoding, and kept in private/m07-audio/. Needs ffmpeg.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { POST as askRoute } from "../app/api/ask/route";
import { POST as listenRoute } from "../app/api/listen/route";
import { askBody } from "../lib/app/ask_body";
import { confirmDraft, draftFromRead } from "../lib/app/draft";
import { resultFor, type Result } from "../lib/app/result";
import { NOT_TOLD } from "../lib/app/strings";
import { answerFrom, type Reply } from "../lib/rules/answer";
import { LEGAL_NOTICE } from "../lib/rules/laws";
import { speakPublic, TTS_MODEL, VOICE } from "../lib/sarvam/tts";
import { QUESTIONS, type TestQuestion } from "./ask_questions";

const AS_OF = "2026-12-25";
const AUDIO = "private/m07-audio";
// Read when it runs, not imported: Vercel type checks this file without the tests folder.
const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")) as { documents: Record<string, any> };
const m00 = read("m00_photographed_extract");
const letters = read("letters_extract");
/** The samples' readings, and L1full: the whole page of L1, with the terms its photo cuts off. */
const documents: Record<string, any> = { ...m00.documents, ...letters.documents };

export function resultOf(id: string): Result {
  const draft = draftFromRead(id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter", documents[id]);
  // Sarvam did not find T5's licence number. No figure depends on it.
  if (draft.fields.licence_no && !draft.fields.licence_no.value) draft.fields.licence_no = { ...draft.fields.licence_no, absent: true };
  const confirmed = confirmDraft(draft, AS_OF);
  if (!confirmed.ok) throw new Error(`${id} could not be confirmed`);
  const worked = resultFor(confirmed.facts, AS_OF);
  if (!worked.ok) throw new Error(`${id} could not be worked out`);
  return worked.result;
}

let visitor = 0;
const post = (body: BodyInit) => new Request("http://localhost/", { method: "POST", body, headers: { "x-real-ip": `check-${visitor++}` } });

async function clip(i: number, text: string): Promise<Uint8Array<ArrayBuffer>> {
  const file = `${AUDIO}/q${i + 1}.webm`;
  if (!existsSync(file)) {
    const mp3 = await speakPublic(text);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.06:sample_rate=48000",
      "-filter_complex", "[0:a]aresample=48000[a];[a][1:a]amix=inputs=2:duration=first:normalize=0", "-ac", "1", "-c:a", "libopus", "-b:a", "32k", file], { input: mp3 });
  }
  return new Uint8Array(readFileSync(file));
}

interface Got { answer: string; facts: string[]; laws: string[]; source: string; pass: boolean; seconds: number }

async function put(q: TestQuestion, question: string): Promise<Got> {
  const result = resultOf(q.document);
  const start = Date.now();
  const response = await askRoute(post(JSON.stringify(askBody(question, result))));
  const seconds = (Date.now() - start) / 1000;
  const body = (await response.json()) as { answer?: Reply | null; source?: string; error?: string };
  if (!response.ok) return { answer: `error: ${body.error}`, facts: [], laws: [], source: "", pass: false, seconds };
  if (!body.answer) return { answer: NOT_TOLD[result.kind].ta, facts: [], laws: [], source: "ours", pass: q.want === null, seconds };
  const { facts, laws } = body.answer;
  const made = answerFrom(result, body.answer);
  const text = [made.shown, ...made.laws.map((r) => `${r.plain_ta} (${r.act}, ${r.section})`), ...(made.laws.length ? [LEGAL_NOTICE.ta] : [])].filter(Boolean).join(" ");
  const { want, may } = q;
  const pass = want !== null && text.startsWith("இந்தத் திரையில் உள்ள") === Boolean(q.relative) && want.facts.every((f) => facts.includes(f)) && want.laws.every((l) => laws.includes(l))
    && facts.every((f) => want.facts.includes(f) || may?.facts?.includes(f)) && laws.every((l) => want.laws.includes(l) || may?.laws?.includes(l));
  return { answer: text, facts, laws, source: `${body.source === "rule" ? "rule, " : ""}${facts.length === 0 ? "law row" : body.source === "model" ? "Sarvam-105B" : "ours"}`, pass, seconds };
}

async function one(q: TestQuestion, i: number) {
  const spoken = async () => {
    const start = Date.now();
    const response = await listenRoute(post(await clip(i, q.ta)));
    const heard = ((await response.json()) as { text?: string }).text;
    const listen = (Date.now() - start) / 1000;
    if (!heard) throw new Error(`question ${i + 1} was not heard (${response.status})`);
    return { heard, listen, got: await put(q, heard) };
  };
  const [typed, voice] = await Promise.all([put(q, q.ta), spoken()]);
  return { q, typed, voice };
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  mkdirSync(AUDIO, { recursive: true });
  const all: Awaited<ReturnType<typeof one>>[] = [];
  for (let i = 0; i < QUESTIONS.length; i += 5) all.push(...(await Promise.all(QUESTIONS.slice(i, i + 5).map((q, j) => one(q, i + j)))));
  const passed = (which: (r: (typeof all)[number]) => Got) => all.filter((r) => which(r).pass).length;
  const median = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)]!.toFixed(1);
  const chosen = (g: Got) => [...g.facts, ...g.laws].map((x) => `\`${x}\``).join(", ") || "none";
  const lines = [
    "# Test questions, typed and spoken", "",
    `Made with \`npm run ask:check\` on ${new Date().toISOString().slice(0, 10)}. Synthetic documents only, as of 25 December 2026. Each question went through the app's own \`/api/ask\`, and the spoken ones through \`/api/listen\` first.`, "",
    `**Right answers: typed ${passed((r) => r.typed)} of ${all.length}, spoken ${passed((r) => r.voice.got)} of ${all.length}.** Median time: ${median(all.map((r) => r.voice.listen))} s to hear a question, ${median(all.flatMap((r) => [r.typed.seconds, r.voice.got.seconds]))} s to answer it.`, "",
    `The spoken questions are not a person's voice. They were made with \`${TTS_MODEL}\` (\`${VOICE.public}\`), with pink noise added, as WebM/Opus at 32 kbit/s. A real voice on a real phone may be heard less well.`, "",
    "\"Wording\" says who wrote the sentence: Sarvam-105B if its text passed our checks, or ours. \"Rule\" means our code chose the answer and the model was not asked. Amounts and dates are always filled in by code. Law rows are shown word for word from `data/laws.json`.", "",
  ];
  for (const [i, { q, typed, voice }] of all.entries()) {
    lines.push(`## ${i + 1}. ${q.ta}`, "", `*${q.en}* On ${q.document}.${q.want ? "" : " **Out of scope.**"}`, "");
    const row = (how: string, asked: string, g: Got) => `| ${how} | ${asked} | ${g.answer} | ${chosen(g)} | ${g.source} | ${g.pass ? "yes" : "**no**"} |`;
    lines.push("| | Question received | Answer | Chosen | Wording | Right |", "| --- | --- | --- | --- | --- | --- |", row("Typed", "as above", typed), row("Spoken", voice.heard, voice.got), "");
  }
  writeFileSync("docs/m07-questions.md", lines.join("\n"));
  console.log(lines.join("\n"));
}

if (process.argv[1]?.endsWith("ask_check.ts")) main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the question check failed");
  process.exitCode = 1;
});
