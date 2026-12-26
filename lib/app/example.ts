/** The home page's example: sample T1, worked out by the same rules as its result screen. */
import { demoTickets } from "./demo";
import { DEMO_DATE } from "./demo_date";
import { confirmDraft } from "./draft";
import { resultFor } from "./result";

export const EXAMPLE_ID = "T1";
export interface ExampleFigures { asOf: string; principalPaise: number; totalPaise: number; savingPaise: number; payBy: string }

export function exampleFigures(): ExampleFigures {
  const checked = confirmDraft(demoTickets().find((t) => t.id === EXAMPLE_ID)!.draft, DEMO_DATE);
  const worked = checked.ok ? resultFor(checked.facts, DEMO_DATE) : null;
  // A build that stops is better than a home page with a wrong or missing figure.
  if (!worked?.ok || worked.result.step?.kind !== "date") throw new Error("the example can no longer be worked out");
  const { facts, interest, step } = worked.result;
  return { asOf: DEMO_DATE, principalPaise: facts.principalPaise, totalPaise: interest.totalPaise, savingPaise: step.savingPaise, payBy: step.payBy };
}
