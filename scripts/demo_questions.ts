/**
 * Makes data/samples/demo/questions.json: the saved questions on samples T1 and L1, answered through
 * the app's own /api/ask, with the answers spoken by the public voice. Uses Sarvam credits: one voice
 * call and up to two chat calls a question. Name a sample, as in `npm run demo:questions -- L1`, to redo
 * only that one. Needs ffmpeg. Stops, writing nothing, if an answer is not the expected one.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { POST as askRoute } from "../app/api/ask/route";
import { answerSpeech } from "../components/ask_card";
import { askBody } from "../lib/app/ask_body";
import type { SavedQuestion } from "../lib/app/demo_questions";
import { demoWords } from "../lib/app/demo_words";
import { NOT_TOLD, T } from "../lib/app/strings";
import { answerFrom, type Reply } from "../lib/rules/answer";
import { speakPublic, TTS_MODEL, VOICE } from "../lib/sarvam/tts";
import { resultOf } from "./ask_check";

const DIR = "data/samples/demo";
/** want: the ids that must be chosen, exactly. Empty: the paper does not say. */
const ASKED: Record<string, { ta: string; en: string; want: string[] }[]> = {
  T1: [
    { ta: "நகையை மீட்க கடைசி தேதி எப்போ? இன்னும் எத்தனை நாள் இருக்கு?", en: "When is the last date to redeem? How many days are left?", want: ["DEADLINE", "DAYS_LEFT"] },
    { ta: "அம்மாவோட சீட்டுக்கு இன்னைக்கு மொத்தம் எவ்வளவு கட்டணும்?", en: "How much in all must be paid today for Amma's ticket?", want: ["TOTAL"] },
    { ta: "ஏலம் விடுறதுக்கு முன்னாடி எனக்கு தகவல் சொல்லுவாங்களா?", en: "Will they tell me before they auction it?", want: ["rule-12-7-v"] },
    { ta: "முதல் மாச வட்டியை கடை முன்கூட்டியே பிடிச்சுக்கலாமா?", en: "Can the shop take the first month's interest in advance?", want: ["act-7-2"] },
  ],
  L1: [
    { ta: "எந்தத் தேதிக்குள்ள கட்டினா பணம் மிச்சமாகும்? எவ்வளவு?", en: "By what date must I pay to save money, and how much?", want: ["SAVING"] },
    { ta: "இப்போ எனக்கு எத்தனை சதவீதம் வட்டி போடுறாங்க?", en: "What per cent interest are they charging me now?", want: ["RATE"] },
    { ta: "இன்னைக்கு தங்கம் விலை என்ன?", en: "What is the price of gold today?", want: [] },
    { ta: "தங்கம் விலை குறைஞ்சா என்ன ஆகும்?", en: "What happens if the gold price falls?", want: ["GOLD_PRICE_CLAUSE"] },
  ],
};

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  let visitor = 0;
  const only = process.argv[2];
  if (only && !ASKED[only]) throw new Error(`no saved questions for ${only}`);
  const jobs = Object.entries(ASKED).filter(([id]) => !only || id === only).flatMap(([id, list]) => list.map((q, i) => ({ id, q, audio: `${id}_question${i + 1}.m4a` })));
  const answered = await Promise.all(jobs.map(async ({ id, q, audio }) => {
    const result = resultOf(id);
    const response = await askRoute(new Request("http://localhost/", { method: "POST", body: JSON.stringify(askBody(q.ta, result)), headers: { "x-real-ip": `demo-${visitor++}` } }));
    const { answer: reply } = (await response.json()) as { answer?: Reply | null };
    const got = reply ? [...reply.facts, ...reply.laws] : reply === null ? [] : ["error"];
    if (got.join() !== q.want.join()) throw new Error(`${audio}: wanted ${q.want.join() || "no answer"}, got ${got.join() || "no answer"}`);
    const answer = reply ? answerFrom(result, reply) : null;
    const shown = answer ? [answer.shown, ...answer.laws.map((row) => row.plain_ta)].filter(Boolean).join(" ") : `${NOT_TOLD[result.kind].ta} ${T.askCan.ta}`;
    return { id, saved: { ta: q.ta, en: q.en, reply: reply ?? null, shown: demoWords(shown), spoken: demoWords(answerSpeech(result.kind, answer), "spoken"), audio } satisfies SavedQuestion };
  }));
  // Only once every answer is right, so no voice call is wasted.
  // Audio already saved for the same words is kept.
  const kept = JSON.parse(readFileSync(`${DIR}/questions.json`, "utf8")).documents as Record<string, SavedQuestion[]>;
  const before = Object.values(kept).flat();
  const changed = answered.filter(({ saved }) => !before.some((b) => b.audio === saved.audio && b.spoken === saved.spoken) || !existsSync(`${DIR}/${saved.audio}`));
  await Promise.all(changed.map(async ({ saved }) => {
    const mp3 = await speakPublic(saved.spoken);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", `${DIR}/${saved.audio}`], { input: mp3 });
  }));
  const documents = Object.fromEntries(Object.keys(ASKED).map((id) => [id, only && id !== only ? kept[id] : answered.filter((a) => a.id === id).map((a) => a.saved)]));
  writeFileSync(`${DIR}/questions.json`, JSON.stringify({ note: `Answers given through /api/ask, not edited. Sarvam-105B chose the facts or law, or a rule in our code did. Spoken by ${TTS_MODEL}, voice ${VOICE.public}.`, documents }, null, 1) + "\n");
  console.log(`${answered.length} questions saved, ${changed.length} voice calls`);
  for (const { id, saved } of answered) console.log(id, saved.ta, "=>", saved.shown);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the demo questions could not be made");
  process.exitCode = 1;
});
