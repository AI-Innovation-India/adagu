/**
 * Translates every sentence in lib/rules/lines_en.ts that data/translations.json does not have yet, and
 * saves what Mayura returned, unedited. A sentence that fails its check is saved as null, so the app
 * answers in English and nothing is asked again. Uses Sarvam credits: about four calls a language.
 * The TEXT_ONLY languages get only the CORE sentences, two calls each, unless --all is given.
 * Name a language to do only that one. --dry shows the number of calls and makes none.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { CORE, EN } from "../lib/rules/lines_en";
import { MOST_CHARACTERS, translate, TRANSLATE_MODEL } from "../lib/sarvam/translate";
import { checkTranslation, splitSentences, TEXT_ONLY, TRANSLATED, type Translations } from "../lib/rules/translated";

const FILE = "data/translations.json";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const [dry, only] = [process.argv.includes("--dry"), process.argv.slice(2).filter((a) => !a.startsWith("--"))];
  const before = JSON.parse(readFileSync(FILE, "utf8")).lines as Translations;
  const all = Object.values(EN) as string[];
  const lines = Object.fromEntries(TRANSLATED.map((lang) => [lang, Object.fromEntries(all.filter((s) => s in (before[lang] ?? {})).map((s) => [s, before[lang][s]!]))])) as Translations;
  let calls = 0;
  await Promise.all(TRANSLATED.filter((lang) => only.length === 0 || only.includes(lang)).map(async (lang) => {
    const batches: string[][] = [];
    const wanted = TEXT_ONLY.includes(lang) && !process.argv.includes("--all") ? CORE.map((key) => EN[key] as string) : all;
    for (const s of wanted.filter((l) => !(l in lines[lang]))) {
      const last = batches.at(-1);
      if (last && [...last, s].join("\n").length <= MOST_CHARACTERS) last.push(s);
      else batches.push([s]);
    }
    calls += batches.length;
    if (dry) return;
    await Promise.all(batches.map(async (batch) => {
      const text = await translate(batch.join("\n"), lang);
      if (existsSync("private")) appendFileSync("private/mayura-raw.jsonl", JSON.stringify({ lang, batch, text }) + "\n"); // so a slip in our own check never costs a second call
      const parts = splitSentences(text, batch.length);
      if (!parts) return console.log(`${lang}: ${batch.length} lines came back as another number, none saved\n${text}`);
      batch.forEach((source, i) => {
        const fault = checkTranslation(source, parts[i], lang);
        if (fault) console.log(`${lang}: fell back (${fault})\n  ${source}\n  ${parts[i]}`);
        lines[lang][source] = fault ? null : parts[i]!;
      });
    }));
  }));
  console.log(`${calls} Mayura calls${dry ? " needed" : ""}`);
  if (dry) return;
  const ordered = Object.fromEntries(TRANSLATED.map((lang) => [lang, Object.fromEntries(all.filter((s) => s in lines[lang]).map((s) => [s, lines[lang][s]]))]));
  writeFileSync(FILE, JSON.stringify({ note: `Translated from English by Sarvam ${TRANSLATE_MODEL}. Not edited, and not checked by a native speaker. null failed the placeholder and digit check, or was read and says something wrong, so the app uses English. The Telugu for the interest already owed came from other words: The interest you already owe here stays the same, even if you move to a new lender now. So did the Malayalam for the interest so far: Until today, the interest is {AMOUNT}.`, lines: ordered }, null, 1) + "\n");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "the lines could not be translated");
  process.exitCode = 1;
});
