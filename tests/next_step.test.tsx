/** What waiting costs, and the home page list built from it. Expected amounts are worked out by hand. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LangProvider } from "../components/lang";
import { TicketCard } from "../components/ticket_card";
import { confirmDraft, draftFromRead } from "../lib/app/draft";
import { homeCard, homeCards } from "../lib/app/home";
import { resultFor } from "../lib/app/result";
import type { SavedTicket } from "../lib/app/store";
import type { Lang } from "../lib/app/strings";
import { addDays } from "../lib/rules/dates";
import { cardSpeech, explanationFor, waitingLines } from "../lib/rules/explanation";
import { letterInterest, type LetterInput } from "../lib/rules/letter";
import { letterNextStep, pawnNextStep } from "../lib/rules/next_step";
import { pawnInterest, type PawnInput } from "../lib/rules/pawn";

const AS_OF = "2026-12-25";
const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")).documents as Record<string, any>;
const saved = { ...read("m00_photographed_extract"), ...read("letters_extract") };
const IDS = ["T1", "T2", "T3", "T4", "T5", "L1", "L2", "L3"];
function ticket(id: string, more: Partial<SavedTicket> = {}): SavedTicket {
  const draft = draftFromRead(id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter", saved[id]);
  if (draft.fields.licence_no && !draft.fields.licence_no.value) draft.fields.licence_no.value = "0000/TEST/PB/2023"; // T5's licence number, the only gap
  return { id, createdAt: IDS.indexOf(id), draft, confirmed: true, photos: [], ...more };
}
function result(id: string, asOf = AS_OF) {
  const checked = confirmDraft(ticket(id).draft, asOf);
  if (!checked.ok) throw new Error("not confirmed");
  const worked = resultFor(checked.facts, asOf);
  if (!worked.ok) throw new Error(worked.problem);
  return worked.result;
}

describe("next charge step", () => {
  test("T1: 2812.50 up to 17 January, 3375.00 from the 18th", () =>
    expect(result("T1").step).toEqual({
      kind: "date", starts: "2027-01-18", daysUntil: 24, payBy: "2027-01-17",
      interestIfPaidByPaise: 281250, interestFromStartPaise: 337500, savingPaise: 56250,
    }));
  test("T3: 13.5 months today, 14 from tomorrow", () => {
    expect(result("T3").interest).toMatchObject({ monthsCharged: 13.5 });
    expect(result("T3", "2026-12-26").interest).toMatchObject({ monthsCharged: 14 });
    expect(result("T3").step).toEqual({
      kind: "date", starts: "2026-12-26", daysUntil: 1, payBy: AS_OF,
      interestIfPaidByPaise: 324000, interestFromStartPaise: 336000, savingPaise: 12000,
    });
  });
  test.each([
    ["T2", 1093, 32795], // 28500 x 14% / 365 = 10.9315; x 30 = 327.945
    ["T4", 4241, 127233], // 86000 x 18% / 365 = 42.4110; x 30 = 1272.329
    ["T5", 1838, 55125], // 36750 x 1.5% / 30 = 18.375; x 30 = 551.25
    ["L3", 17096, 512877], // 240000 x 26% / 365 = 170.9589; x 30 = 5128.767
  ])("%s grows by the day", (id, perDayPaise, per30DaysPaise) => expect(result(id).step).toEqual({ kind: "daily", perDayPaise, per30DaysPaise }));
  test("letters use the next slab", () => {
    expect(result("L1").step).toMatchObject({ kind: "date", payBy: "2026-12-30", starts: "2026-12-31", savingPaise: 124931 });
    // 75500 x 18% x 180/365 = 6701.92; x 24% x 181/365 = 8985.53
    expect(result("L2").step).toMatchObject({ kind: "date", payBy: "2027-01-06", starts: "2027-01-07", interestIfPaidByPaise: 670192, interestFromStartPaise: 898553, savingPaise: 228361 });
  });
  test.each(["month_part_full", "month_half_15"] as const)("%s: every day of two years, including month ends", (convention) => {
    for (const pawnDate of ["2026-01-31", "2028-01-30", "2026-08-17"]) {
      const at = (asOf: string): PawnInput => ({ principalPaise: 1000000, rate: "2", unit: "per_month", pawnDate, asOf, convention });
      const paise = (asOf: string) => { const r = pawnInterest(at(asOf)); if (!r.ok) throw new Error(r.problem); return r.interestPaise; };
      for (let day = 0; day < 730; day++) {
        const asOf = addDays(pawnDate, day);
        const step = pawnNextStep(at(asOf));
        if (step?.kind !== "date") throw new Error(`no step on ${asOf}`);
        expect(step.payBy >= asOf && addDays(step.payBy, 1) === step.starts).toBe(true);
        expect([paise(asOf), paise(step.payBy), paise(step.starts)]).toEqual([step.interestIfPaidByPaise, step.interestIfPaidByPaise, step.interestFromStartPaise]);
        expect(step.savingPaise).toBeGreaterThan(0);
      }
    }
  }, 15_000);
  test("no convention, no step", () =>
    expect(pawnNextStep({ principalPaise: 100, rate: "2", unit: "per_month", pawnDate: AS_OF, asOf: AS_OF, convention: null })).toBeNull());
  test("a letter promises only what its table says", () => {
    const step = (...slabs: [number | null, string][]) => {
      const input: LetterInput = { principalPaise: 10000000, processingFeePaise: 0, slabBasis: "whole_period", loanDate: "2026-12-01", asOf: AS_OF, slabs: slabs.map(([withinDays, rate]) => ({ withinDays, rate, unit: "per_annum" })) };
      const interest = letterInterest(input);
      if (!interest.ok) throw new Error(interest.problem);
      return letterNextStep(input, interest);
    };
    expect(step([30, "12"], [null, "18"])?.kind).toBe("date");
    expect(step([30, "12"], [null, "12"])).toBeNull(); // the same rate is not called a dearer one
    expect(step([30, "12"], [null, "10"])).toBeNull();
    expect(step([30, "12"])).toBeNull(); // nothing printed for after 30 days
    expect(step([90, "12"])?.kind).toBe("daily");
  });
  test("an equal next rate is not described as higher", () => {
    const L1 = ticket("L1");
    const draft = { ...L1.draft, rows: L1.draft.rows.map((r) => ({ ...r, rate_number: { value: "16", source: null } })) };
    const checked = confirmDraft(draft, AS_OF);
    const worked = checked.ok && resultFor(checked.facts, AS_OF);
    if (!worked || !worked.ok) throw new Error("not worked out");
    expect(explanationFor(worked.result)!.case).toBe("letter_next_no_saving");
  });
});

describe("home page", () => {
  const cards = homeCards([...IDS].reverse().map((id) => ticket(id)), AS_OF);
  test("urgent first, then by nearest date, then undated, then unconfirmed", () => {
    expect(cards.map((c) => c.ticket.id)).toEqual(["T3", "T2", "L1", "L2", "T1", "T4", "T5", "L3"]);
    expect(cards.filter((c) => c.urgent).map((c) => c.ticket.id)).toEqual(["T3", "T2"]);
    const withNew = homeCards([ticket("T3", { id: "new", confirmed: false }), ...IDS.map((id) => ticket(id))], AS_OF);
    expect(withNew.at(-1)).toMatchObject({ ticket: { id: "new" }, result: null, urgent: false });
  });
  test("the line on each card", () =>
    expect(Object.fromEntries(cards.map((c) => [c.ticket.id, [waitingLines(c.result!, "en").join(" "), waitingLines(c.result!, "ta").join(" ")]]))).toEqual({
      T1: ["Pay by 17 January 2027 to save ₹562.50.", "17 ஜனவரி 2027-க்குள் கட்டினால், ₹562.50 மிச்சமாகும்."],
      T2: ["Pay by 9 January 2027. After that the shop may auction the jewel.", "9 ஜனவரி 2027-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம்."],
      T3: ["Pay today to save ₹120.00.", "இன்றே கட்டினால், ₹120.00 மிச்சமாகும்."],
      T4: ["₹1,272.33 is added every month you wait.", "காத்திருக்கும் ஒவ்வொரு மாதமும் ₹1,272.33 வட்டி கூடும்."],
      T5: ["₹551.25 is added every month you wait.", "காத்திருக்கும் ஒவ்வொரு மாதமும் ₹551.25 வட்டி கூடும்."],
      L1: ["Pay by 30 December 2026 to save ₹1,249.31.", "30 டிசம்பர் 2026-க்குள் கட்டினால், ₹1,249.31 மிச்சமாகும்."],
      L2: ["Pay by 6 January 2027 to save ₹2,283.61.", "6 ஜனவரி 2027-க்குள் கட்டினால், ₹2,283.61 மிச்சமாகும்."],
      L3: ["₹5,128.77 is added every month you wait.", "காத்திருக்கும் ஒவ்வொரு மாதமும் ₹5,128.77 வட்டி கூடும்."],
    }));
  test("the voice gets Tamil words only, in the same meaning", () => {
    for (const id of IDS) expect(cardSpeech(result(id)), id).toMatch(/^[\u0b80-\u0bff .,;]+$/);
    expect(cardSpeech(result("L1"))).toBe("இரண்டாயிரத்து இருபத்தாறு டிசம்பர் முப்பதாம் தேதிக்குள் கட்டினால், ஆயிரத்து இருநூற்று நாற்பத்தொன்பது ரூபாய் முப்பத்தொரு பைசா மிச்சமாகும்.");
    expect(cardSpeech(result("T3"))).toContain("நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம்.");
  });
  const html = (id: string, lang: Lang, more?: Partial<SavedTicket>) =>
    renderToStaticMarkup(<LangProvider initial={lang}><ul><TicketCard card={homeCard(ticket(id, more), AS_OF)} /></ul></LangProvider>);
  test("a close or past date shows the law behind it; nothing else shows a law", () => {
    const T3 = html("T3", "en");
    for (const text of ["until it is actually sold at auction", "s.11(2)", "Rule 12(7)(v)", "s.12(4)", "within thirty days", "Information, not legal advice."]) expect(T3).toContain(text);
    for (const text of ["s.12(1)", "only at a public auction", "Information, not legal advice."]) expect(html("T2", "en")).toContain(text);
    expect(html("T2", "en")).not.toContain("every month you wait");
    expect(html("T3", "ta")).toContain("நகை ஏலத்தில் விற்கப்படும் வரை");
    for (const id of IDS.filter((x) => x !== "T3" && x !== "T2")) expect(html(id, "en"), id).not.toMatch(/Pawnbrokers|legal advice/);
  });
  test("owner label, and no figure before confirming", () => {
    expect(html("T1", "ta", { owner: "அம்மா" })).toContain('<strong class="owner">அம்மா</strong>');
    expect(html("T1", "ta")).not.toContain("owner");
    expect(html("T1", "en", { confirmed: false })).not.toContain("₹");
  });
  test("the play button is not inside the link", () => expect(html("T1", "en")).toMatch(/<\/a><button/));
});
