import { STEP_LINES, TEMPLATES } from "../lib/rules/templates_ta";

export function reviewDocument(): { text: string; count: number } {
  const lines = new Map<string, { meaning: string; cases: string[] }>();
  for (const { when, lines: list } of Object.values(TEMPLATES))
    for (const { ta, meaning } of list) {
      const seen = lines.get(ta);
      if (seen) seen.cases.push(when);
      else lines.set(ta, { meaning, cases: [when] });
    }
  for (const { when, ta, en } of Object.values(STEP_LINES)) lines.set(ta, { meaning: en, cases: [when] });
  const rows = [...lines].map(([ta, { meaning, cases }], i) => `| ${i + 1} | ${ta} | ${meaning} | ${cases.join("; ")} | [ ] |`);
  const text = [
    "# Tamil lines to review", "",
    `${rows.length} lines, to be checked by a Tamil reader. Generated from \`lib/rules/templates_ta.ts\` by \`npm run review:tamil\`, so make corrections in that file.`, "",
    "Code fills in the words in curly braces. A line used in several cases is listed once.", "",
    "| No. | Tamil | Meaning | Used for | OK |", "| --- | --- | --- | --- | --- |", ...rows, "",
  ].join("\n");
  return { text, count: rows.length };
}
