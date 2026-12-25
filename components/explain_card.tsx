"use client";
import type { Result } from "../lib/app/result";
import { T } from "../lib/app/strings";
import { explanationFor, fillIn, templateSentences } from "../lib/rules/explanation";
import { useLang } from "./lang";
import { PlayButton } from "./play_button";

/** The answer in a few Tamil sentences of our own, with a play button. Always Tamil, whatever the screen language. */
export function ExplainCard({ result }: { result: Result }) {
  const { t } = useLang();
  const explanation = explanationFor(result);
  if (!explanation) return null;
  const sentences = templateSentences(explanation.case);
  const spoken = fillIn(sentences, explanation, "spoken");
  return (
    <section className="explain">
      <h2>{t(T.explain)}</h2>
      <p lang="ta" className="words">{fillIn(sentences, explanation, "shown")}</p>
      <PlayButton key={spoken} text={spoken} />
    </section>
  );
}
