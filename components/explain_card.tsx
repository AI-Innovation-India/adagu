"use client";
import type { Result } from "../lib/app/result";
import { T } from "../lib/app/strings";
import { resultSummary, summaryLines } from "../lib/rules/explanation";
import { OtherAnswer, useAnswerLang } from "./answer_lang";
import { useLang } from "./lang";
import { PlayButton } from "./play_button";
import { useWords } from "./site";

/** The answer in a few sentences of our own, with a play button. Tamil, or the answer language that was picked. */
export function ExplainCard({ result, speak = false }: { result: Result; speak?: boolean }) {
  const { t } = useLang();
  const words = useWords();
  const { answerLang, picked } = useAnswerLang();
  const auto = speak && !picked;
  const summary = (as: "shown" | "spoken") => { const text = resultSummary(result, as); return text && words(text, as); };
  const [shown, spoken] = [summary("shown"), summary("spoken")];
  if (!shown || !spoken) return null;
  if (answerLang !== "ta") {
    const { lines, law } = summaryLines(result)!;
    return (
      <section className="explain">
        <h2>{t(T.explainOther)}</h2>
        <OtherAnswer to={answerLang} lines={lines} laws={law ? [law] : []} auto={auto} />
      </section>
    );
  }
  return (
    <section className="explain">
      <h2>{t(T.explain)}</h2>
      <p lang="ta" className="words">{shown}</p>
      <PlayButton key={spoken} text={spoken} auto={auto} />
    </section>
  );
}
