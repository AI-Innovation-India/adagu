/** A result that cannot be shown gives a message and a button, never a blank. The clicking is checked in a browser. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { LangProvider } from "../components/lang";
import { Catch, ResultFault, Worked } from "../components/safe_result";
import { demoTickets } from "../lib/app/demo";
import { reportFault } from "../lib/app/trace";
import { DEMO_DATE } from "../lib/app/demo_date";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("the message and the button are in the language of the screen", () => {
  const show = (lang: "ta" | "en") => renderToStaticMarkup(<LangProvider initial={lang}><ResultFault trace="a1b2c3" onRecalculate={() => {}} /></LangProvider>);
  expect(show("ta")).toContain("கணக்கைக் காட்ட முடியவில்லை");
  expect(show("ta")).toContain("மீண்டும் கணக்கிடு</button>");
  expect(show("en")).toContain("The result could not be shown");
  expect(show("en")).toContain("Recalculate</button>");
  expect(show("ta")).toContain("trace a1b2c3");
});

test("details that no longer pass the check are a fault, and the error has no value in it", () => {
  const { draft } = demoTickets()[0]!;
  const work = (d: typeof draft) => renderToStaticMarkup(<LangProvider><Worked draft={d} asOf={DEMO_DATE} speak={false} /></LangProvider>);
  expect(work(draft)).toContain('data-figure="total"');
  const broken = { ...draft, fields: { ...draft.fields, principal: { value: "SECRET-1", source: null } } };
  expect(() => work(broken)).toThrow(/^confirmed details no longer pass the check$/);
  expect(Catch.getDerivedStateFromError()).toEqual({ failed: true });
});

test("a fault is reported by trace ID, step, code and version only, and tried again if the connection is bad", async () => {
  vi.useFakeTimers();
  const sent: unknown[][] = [];
  vi.stubGlobal("fetch", async (...args: unknown[]) => { sent.push(args); if (sent.length < 3) throw new TypeError("offline"); return new Response(null, { status: 204 }); });
  const done = reportFault({ trace: "a1b2c3", step: "rules", error: "result_missing" });
  await vi.advanceTimersByTimeAsync(40_000);
  await done;
  expect(sent).toHaveLength(3);
  for (const [url, init] of sent) {
    expect(url).toBe("/api/fault");
    expect(Object.keys(init as object).sort()).toEqual(["body", "keepalive", "method", "signal"]);
    expect((init as RequestInit).body).toBe('{"trace":"a1b2c3","step":"rules","error":"result_missing","version":"dev"}');
  }
});
