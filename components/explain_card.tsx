"use client";
import type { Result } from "../lib/app/result";
import { T } from "../lib/app/strings";
import { resultSummary } from "../lib/rules/explanation";
import { useLang } from "./lang";
import { PlayButton } from "./play_button";

/** The answer in a few Tamil sentences of our own, with a play button. Always Tamil, whatever the screen language. */
export function ExplainCard({ result, speak = false }: { result: Result; speak?: boolean }) {
  const { t } = useLang();
  const [shown, spoken] = [resultSummary(result, "shown"), resultSummary(result, "spoken")];
  if (!shown || !spoken) return null;
  return (
    <section className="explain">
      <h2>{t(T.explain)}</h2>
      <p lang="ta" className="words">{shown}</p>
      <PlayButton key={spoken} text={spoken} auto={speak} />
    </section>
  );
}
