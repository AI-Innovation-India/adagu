/** A bank or finance company loan read as a pawn ticket: no last date and no law, anywhere. And a ticket with no items. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST as askRoute } from "../app/api/ask/route";
import { AnswerView, answerSpeech } from "../components/ask_card";
import { ConfirmForm } from "../components/confirm_form";
import { LangProvider } from "../components/lang";
import { ResultView } from "../components/result_view";
import { SiteProvider } from "../components/site";
import { TicketCard } from "../components/ticket_card";
import { ask } from "../lib/app/ask";
import { askBody } from "../lib/app/ask_body";
import { demoTickets } from "../lib/app/demo";
import { confirmDraft, draftFromRead, type Draft } from "../lib/app/draft";
import { homeCard } from "../lib/app/home";
import { readQuestion } from "../lib/app/question";
import { resultFor, type TicketResult } from "../lib/app/result";
import { T } from "../lib/app/strings";
import { toDocument } from "../lib/documents/schemas";
import { factsFor, lawsFor, type Answer } from "../lib/rules/answer";
import { cardSpeech, notesSpeech, resultSummary, summaryLines } from "../lib/rules/explanation";
import { LAWS, LEGAL_NOTICE } from "../lib/rules/laws";
import { COMPANY_LOAN, COMPANY_LOAN_SPOKEN, isCompanyLoan } from "../lib/rules/lender";
import { answerIn, TRANSLATED } from "../lib/rules/translated";

vi.mock("next/navigation", () => ({ usePathname: () => "/scan", useRouter: () => ({}) }));
beforeEach(() => { for (const l of ["info", "error"] as const) vi.spyOn(console, l).mockImplementation(() => {}); vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.stubEnv("DEMO_ONLY", ""); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const TODAY = "2026-12-28";
let visitor = 0;
/** As Saaras wrote it on 28 December 2026. */
const THREE_OR_FOUR = "இப்ப நான் வந்து அந்த கரண்ட் டேட்ல கட்டாம நான் ஒரு மூணு மாசம் நாலு மாசம் தள்ளி கட்டினா என்ன ஆகும்?";
const f = (value: string, source_text = value) => ({ value, source_text });
/** The filled Punjab & Sind form, a made-up loan: 40,000 at 18% a year from 1 June 2026, for 12 months. */
const FORM = {
  shop: f("PUNJAB & SIND BANK"), pawn_date: f("01/06/2026", "விநியோகிக்கப்பட்ட தேதி 01/06/2026"), principal: f("Rs. 40,000/-", "கடன் தொகை Rs. 40,000/-"),
  rate_number: f("18", "வட்டி விகிதம் 18% p.a."), rate_unit: f("p.a.", "வட்டி விகிதம் 18% p.a."),
};
function bankDraft(form: object = FORM, answers = {}): Draft {
  const draft = draftFromRead("pawn_ticket", toDocument("pawn_ticket", form));
  for (const name of ["licence_no", "ticket_no"]) draft.fields[name] = { value: "", source: null, absent: true };
  draft.fields.interest_rule = { value: "month_part_full", source: null };
  return { ...draft, answers: { ...draft.answers, ...answers } };
}
function worked(draft: Draft, asOf = TODAY): TicketResult {
  const checked = confirmDraft(draft, asOf);
  if (!checked.ok) throw new Error(JSON.stringify(checked.issues));
  const result = resultFor(checked.facts, asOf);
  if (!result.ok || result.result.kind !== "pawn_ticket") throw new Error("not worked out");
  return result.result;
}
const t1 = () => demoTickets()[0]!;
const screen = (result: TicketResult, lang: "ta" | "en") => renderToStaticMarkup(<LangProvider initial={lang}><SiteProvider demoOnly={false}><ResultView result={result} /></SiteProvider></LangProvider>);
/** Any trace of the pawnbroker deadline, an auction or a law row. */
const PAWN_LAW = [
  /8 (?:ஜூன்|June?) 2027/, /ஜூன் எட்டாம்/, /2027-06-08/, /ஏலம்|ஏலத்த/, /auction/i, /Pawnbrokers/i, /அடகுத் தொழில/, /கடைசித் தேதி (?:\d|இரண்டாயிர)/, /Redeem by/,
  ...LAWS.flatMap((row) => [row.plain_en, row.plain_ta, row.short_en, row.short_ta, row.quote]), LEGAL_NOTICE.en, LEGAL_NOTICE.ta, T.deadline.ta, T.deadline.en,
];
const lawIn = (text: string) => PAWN_LAW.filter((p) => (typeof p === "string" ? text.includes(p) : p.test(text))).map(String);
const plain = (html: string) => html.replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');

describe("the filled Punjab & Sind form", () => {
  test("the result screen: the bank line, the interest, and no deadline or law", () => {
    for (const lang of ["ta", "en"] as const) {
      const html = plain(screen(worked(bankDraft()), lang));
      expect(lawIn(html)).toEqual([]);
      expect(html).toContain(COMPANY_LOAN[lang]);
      expect(html).not.toContain('data-figure="deadline"');
      for (const figure of ["₹4,200.00", "₹44,200.00"]) expect(html).toContain(figure);
    }
  });
  test("the same at every age of the loan, and whatever is answered about charges and language", () => {
    for (const asOf of ["2026-06-02", "2027-05-20", "2027-06-07", "2027-06-09", "2029-01-01"]) {
      const result = worked(bankDraft(FORM, { received: "30000", extraCharges: "500", hasTamil: "no", hasEnglish: "no", agreedMonths: "18" }), asOf);
      expect([result.window, result.windowLaw, result.notes.flags, result.notes.legalNotice, lawsFor(result), notesSpeech(result)]).toEqual([null, null, [], null, [], null]);
      expect(lawIn(plain(screen(result, "ta")) + plain(screen(result, "en"))), asOf).toEqual([]);
      expect(Object.keys(factsFor(result)).filter((id) => /DEADLINE|DAYS_LEFT/.test(id))).toEqual([]);
    }
  });
  test("what is spoken, on the result and on the home card", () => {
    const result = worked(bankDraft());
    for (const said of [resultSummary(result, "spoken")!, cardSpeech(result)!]) {
      expect(said).toContain(COMPANY_LOAN_SPOKEN);
      expect(said).not.toContain("/");
      expect(lawIn(said)).toEqual([]);
    }
    const card = homeCard({ ...t1(), draft: bankDraft(), confirmed: true }, "2027-06-01");
    expect(card.urgent).toBe(false);
    const html = plain(renderToStaticMarkup(<LangProvider initial="en"><SiteProvider demoOnly={false}><TicketCard card={card} /></SiteProvider></LangProvider>));
    expect(lawIn(html)).toEqual([]);
    expect(html).toContain(COMPANY_LOAN.en);
  });
  test("other languages: no deadline line and no law row", () => {
    const { lines, law } = summaryLines(worked(bankDraft()))!;
    expect([lines.map((l) => l.key), law]).toEqual([["interest", "total", "companyLoan", "companyTerms", "payBy"], null]);
    for (const lang of TRANSLATED) {
      const said = answerIn(lang, lines);
      expect(said.lang, "not in English").toBe(lang);
      expect(lawIn(said.shown), lang).toEqual([]);
    }
  });

  const inFull = (answer: Answer | null) => plain(renderToStaticMarkup(<LangProvider initial="en"><SiteProvider demoOnly={false}><AnswerView kind="pawn_ticket" answer={answer} /></SiteProvider></LangProvider>)) + answerSpeech("pawn_ticket", answer);
  test("3 or 4 months later, asked aloud: the figures, the bank line, and nothing else", async () => {
    vi.stubGlobal("fetch", () => { throw new Error("nothing is sent"); });
    const result = worked(bankDraft());
    const answer = (await ask(askBody(THREE_OR_FOUR, result), result, "a1b2c3"))!;
    expect(answer.shown).toBe(`28 மார்ச் 2027 அன்று கட்டினால் வட்டி ₹6,000.00, மொத்தம் ₹46,000.00. 28 ஏப்ரல் 2027 அன்று கட்டினால் வட்டி ₹6,600.00, மொத்தம் ₹46,600.00. 1 ஜனவரி 2027 அன்று கட்டினால் வட்டி ₹4,200.00, மொத்தம் ₹44,200.00. ${COMPANY_LOAN.ta}`);
    expect(answer.spoken).toContain("ஆறாயிரத்து அறுநூறு ரூபாய்");
    expect(answer.spoken.endsWith(COMPANY_LOAN_SPOKEN)).toBe(true);
    expect([answer.laws, lawIn(inFull(answer))]).toEqual([[], []]);
  });
  test("paying years later says no deadline either", async () => {
    const result = worked(bankDraft());
    const answer = (await ask(askBody("2 வருஷம் கழிச்சு கட்டினா எவ்வளவு?", result), result, "a1b2c3"))!;
    expect([answer.laws, lawIn(inFull(answer))]).toEqual([[], []]);
  });

  /** Through the real server route, with a made-up model reply. */
  async function typed(question: string, reply?: object) {
    const result = worked(bankDraft());
    let calls = 0;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url === "/api/ask") return askRoute(new Request("http://localhost/api/ask", { method: "POST", body: init.body!, headers: { "x-real-ip": `bank-${visitor++}` } }));
      calls++;
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(reply) } }] });
    });
    return { answer: await ask(askBody(question, result), result, "a1b2c3"), calls };
  }
  test.each(["கடைசி தேதி எப்போ?", "ஏலம் விடுவாங்களா?", "சட்டம் என்ன சொல்லுது?", "What is the last date?", "Can they auction my jewel?"])("typed: %s gets the bank line, without a model", async (question) => {
    const { answer, calls } = await typed(question);
    expect([answer!.shown, calls]).toEqual([COMPANY_LOAN.ta, 0]);
    expect([answer!.laws, lawIn(inFull(answer))]).toEqual([[], []]);
  });
  test("a model that calls it a question about law gets the bank line; one that names a law row is refused", async () => {
    const choice = { question_in_english: "What are my rights here?", about_a_different_ticket: false, about: "law_and_auctions", fact_1: "NONE", fact_2: "NONE", sentence_1: "", sentence_2: "" };
    expect((await typed("எனக்கு என்ன உரிமை இருக்கு?", choice)).answer!.shown).toBe(COMPANY_LOAN.ta);
    await expect(typed("எனக்கு என்ன உரிமை?", { ...choice, about: "this_loan", fact_1: "DEADLINE" })).rejects.toThrow();
  });
  test("only a true mark on a pawn ticket is accepted by the server", () => {
    const body = askBody("x", worked(bankDraft()));
    expect(readQuestion(body)!.result).toMatchObject({ window: null });
    for (const company of [false, "yes", null]) expect(readQuestion({ ...body, facts: { ...body.facts, company } })).toBeNull();
  });
});

describe("which papers it is", () => {
  const company = (name: string, hasLicence = false, ...printed: string[]) => isCompanyLoan({ name, hasLicence, printed });
  const BANKS = ["Punjab & Sind Bank", "SBI BANK LTD", "இந்தியன் வங்கி", "ஏபிசி பேங்க்"];
  const FINANCE = ["ABC Finance", "Sri Lakshmi Finance", "Muthoot Finance Ltd", "Muthu Fincorp Ltd", "X Financiers", "ஏபிசி பைனான்ஸ்", "ஏபிசி ஃபைனான்ஸ்", "ஒரு நிதி நிறுவனம்"];
  test.each([...BANKS, ...FINANCE])("%s is one, with no licence and no pawn words", (name) => expect(company(name)).toBe(true));
  test.each(BANKS)("%s is one whatever else was read", (name) => expect(company(name, true, "அடகு வைத்த தேதி", "Pawn Ticket No: 12")).toBe(true));
  test.each(FINANCE)("%s is a pawn shop when its paper says so", (name) => {
    expect(company(name, true)).toBe(false);
    for (const line of ["அடகுச் சீட்டு எண்: 12", "அடகு வைத்த தேதி: 01-06-2026", "PAWN TICKET No. 12", "Licensed Pawnbroker", "Pawn Brokers Lic. No"]) expect(company(name, false, "Rs. 40,000", line), line).toBe(false);
  });
  test.each(["K.V.S. BANKERS (PAWN)", "Sri Bankers", "Thiruvarul Finance & Pawn", "Mayil Jewel Loan Centre", "லட்சுமி அடகு கடை", "River Bankside Jewels", ""])("%s is not", (name) => expect([company(name), company(name, true)]).toEqual([false, false]));

  const NAMED = (shop: string) => ({ ...FORM, shop: f(shop), pawn_date: f("01/06/2026"), principal: f("Rs. 40,000/-"), rate_number: f("18", "18% p.a."), rate_unit: f("p.a.", "18% p.a.") });
  test("Sri Lakshmi Finance with a licence number: a pawn ticket, with its deadline and law row", () => {
    const draft = bankDraft(NAMED("Sri Lakshmi Finance"));
    draft.fields.licence_no = { value: "PB/TEST/77/2024", source: "Licence No: PB/TEST/77/2024" };
    const result = worked(draft);
    expect(result).toMatchObject({ window: { deadline: "2027-06-08", status: "OPEN" }, windowLaw: { id: "act-11-1" } });
    const html = plain(screen(result, "en"));
    for (const text of ["8 June 2027", LEGAL_NOTICE.en]) expect(html).toContain(text);
    expect(html).not.toContain(COMPANY_LOAN.en);
  });
  test("Sri Lakshmi Finance with a pawn word on any line that was read, also an item's", () => {
    const named = bankDraft(NAMED("Sri Lakshmi Finance"));
    expect(worked(named).window).toBeNull();
    const dated = { ...named, fields: { ...named.fields, pawn_date: { value: "01/06/2026", source: "அடகு வைத்த தேதி 01/06/2026" } } };
    const cell = { value: "x", source: "அடகு பொருள்: x" };
    const itemised = { ...named, rows: [{ description: cell, gross_weight: cell, net_weight: cell }] };
    for (const draft of [dated, itemised]) expect(worked(draft).window).toMatchObject({ deadline: "2027-06-08" });
  });
  test("a Muthoot loan with made-up figures: a finance company, scanned as a pawn ticket or as a letter", () => {
    const { mismatch, ...asTicket } = bankDraft(NAMED("Muthoot Finance Ltd"));
    expect(mismatch).toBe("maybe"); // so the app first reads it again as a letter; this is when that does not fit
    const scanned = worked(asTicket);
    expect(scanned.window).toBeNull();
    expect(lawIn(plain(screen(scanned, "ta")) + plain(screen(scanned, "en")))).toEqual([]);
    const letter = demoTickets().find((t) => t.draft.kind === "gold_loan_letter")!.draft;
    const checked = confirmDraft({ ...letter, fields: { ...letter.fields, lender: { value: "Muthoot Finance Ltd", source: "Muthoot Finance Ltd" } } }, "2026-12-25");
    if (!checked.ok) throw new Error("not confirmed");
    const result = resultFor(checked.facts, "2026-12-25");
    if (!result.ok) throw new Error("not worked out");
    expect(result.result.kind).toBe("gold_loan_letter");
    for (const lang of ["ta", "en"] as const) {
      const html = plain(screen(result.result as unknown as TicketResult, lang));
      expect(LAWS.filter((row) => html.includes(row[`plain_${lang}`]) || html.includes(row[`short_${lang}`]))).toEqual([]);
      expect(html).not.toContain(T.deadline[lang]);
    }
  });
  test("every sample ticket is still a pawn ticket, also with its licence not on the paper", () => {
    for (const { draft } of demoTickets().filter((t) => t.draft.kind === "pawn_ticket")) {
      const unlicensed = { ...draft, fields: { ...draft.fields, licence_no: { value: "", source: null, absent: true } } };
      expect(worked(unlicensed, "2026-12-25").window, draft.fields.shop!.value).not.toBeNull();
    }
  });
});

test("T1, a pawn shop's ticket: deadline and law as before", async () => {
  const result = worked(t1().draft, "2026-12-25");
  const row = LAWS.find((r) => r.id === "act-11-1")!;
  expect(result).toMatchObject({ window: { deadline: "2027-08-24", status: "OPEN" }, windowLaw: row });
  expect("company" in result.facts).toBe(false);
  for (const lang of ["ta", "en"] as const) {
    const html = plain(screen(result, lang));
    for (const text of [T.deadline[lang], row[`plain_${lang}`], LEGAL_NOTICE[lang], lang === "ta" ? "24 ஆகஸ்ட் 2027" : "24 August 2027"]) expect(html).toContain(text);
    expect(html).not.toContain(COMPANY_LOAN[lang]);
  }
  const answer = (await ask(askBody(THREE_OR_FOUR, result), result, "a1b2c3"))!;
  expect(answer.shown).toMatch(/^24 ஆகஸ்ட் 2027-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம்\./);
  expect(answer.laws.map((l) => l.id)).toEqual(["act-12-1", "rule-12-7-v"]);
});

describe("pledged items are optional on a pawn ticket", () => {
  test("Confirm works with none, and the figures are the same", () => {
    const { draft } = t1();
    const none = confirmDraft({ ...draft, rows: [] }, "2026-12-25");
    expect(none.ok).toBe(true);
    expect(none).toEqual(confirmDraft(draft, "2026-12-25"));
  });
  test("the screen says so, and shows no problem", () => {
    const html = renderToStaticMarkup(<LangProvider initial="en"><SiteProvider demoOnly={false}><ConfirmForm initial={{ ...t1().draft, rows: [] }} initialOwner="" photos={[]} asOf="2026-12-25" onConfirm={() => {}} /></SiteProvider></LangProvider>);
    expect(html).toContain(T.noItems.en);
    expect(html).not.toContain("problem boxed");
  });
});
