/** The 8 saved M00 photo readings, through the confirm step, to the figures on the result screen. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LangProvider } from "../components/lang";
import { ResultView } from "../components/result_view";
import { changeKind, confirmDraft, conventionFrom, draftFromRead, FIELDS, type Draft } from "../lib/app/draft";
import { resultFor, todayInIndia } from "../lib/app/result";
import type { Lang } from "../lib/app/strings";
import { DEFINITIONS, type DocumentKind } from "../lib/documents/schemas";
import { redemption } from "../lib/rules/pawn";

const AS_OF = "2026-12-25";
const key = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { documents: any[] };
const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")).documents as Record<string, any>;
const saved = { ...read("m00_photographed_extract"), ...read("letters_extract") };
const doc = (id: string) => key.documents.find((d) => d.id === id)!;
const kindOf = (id: string): DocumentKind => (id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter");
const draftOf = (id: string) => draftFromRead(kindOf(id), saved[id]);

/** What a person holding the paper would confirm, taken from the answer key. */
function wanted(id: string): Record<string, string> {
  const { fields: f, computed: c } = doc(id);
  return id.startsWith("T")
    ? { shop: f.shop_name_en, licence_no: f.licence_no, ticket_no: f.ticket_no, pawn_date: f.pawn_date, principal: String(f.principal), rate_number: f.interest_rate, rate_unit: f.interest_rate_unit, interest_rule: c.interest_rule }
    : { lender: f.lender_name_en, loan_no: f.loan_no, loan_date: f.loan_date, principal: String(f.principal), processing_fee: f.processing_fee };
}
/** Fills only what was not found, as the person must before going on. Everything read is left as read. */
function fillMissing(id: string): { draft: Draft; filled: string[] } {
  const draft = draftOf(id);
  const { fields } = FIELDS[draft.kind];
  const filled = fields.filter(({ name, optional }) => !optional && !draft.fields[name]!.value).map(({ name }) => name);
  const typed = filled.map((name) => [name, { value: wanted(id)[name]!, source: null }]);
  return { draft: { ...draft, fields: { ...draft.fields, ...Object.fromEntries(typed) } }, filled };
}
function facts(draft: Draft) {
  const c = confirmDraft(draft, AS_OF);
  if (!c.ok) throw new Error(JSON.stringify(c.issues));
  return c.facts;
}
function screen(draft: Draft, lang: Lang = "en") {
  const worked = resultFor(facts(draft), AS_OF);
  if (!worked.ok) throw new Error(worked.problem);
  const html = renderToStaticMarkup(<LangProvider initial={lang}><ResultView result={worked.result} /></LangProvider>);
  const amounts = Object.fromEntries([...html.matchAll(/data-figure="([\w-]+)">.*?class="amount">([^<]*)</gs)].map((m) => [m[1], m[2]]));
  return { html, amounts, asOfs: html.match(/class="as-of">([^<]*)</g) ?? [], flags: [...html.matchAll(/data-flag="(\w+)"/g)].map((m) => m[1]) };
}
// Formatted without the app's own code, so a fault there cannot hide.
const rupees = (s: string) => `₹${Number(s).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });

test("the confirm screen has every field that is read", () => {
  for (const kind of ["pawn_ticket", "gold_loan_letter"] as const) {
    expect(FIELDS[kind].rows).toBe(DEFINITIONS[kind].list.name);
    expect(FIELDS[kind].fields.map((f) => f.name)).toEqual(Object.keys(DEFINITIONS[kind].fields));
    expect(FIELDS[kind].columns.map((f) => f.name)).toEqual(Object.keys(DEFINITIONS[kind].list.fields));
  }
});

describe("result screen equals answer_key.json", () => {
  test.each(key.documents.map((d) => d.id as string))("%s", (id) => {
    const { draft, filled } = fillMissing(id);
    expect(filled).toEqual(id === "T5" ? ["licence_no"] : []); // the only value M00 did not find
    const { computed: c, fields: f } = doc(id);
    const read = facts(draft);
    expect([read.principalPaise, read.startDate]).toEqual([f.principal * 100, f.pawn_date ?? f.loan_date]);

    const { amounts, asOfs, flags, html } = screen(draft);
    expect(amounts.interest).toBe(rupees(c.interest_owed));
    expect(amounts.total).toBe(rupees(c.total_payable));
    if (id.startsWith("T")) {
      expect(amounts.deadline).toBe(longDate(c.redemption_deadline));
      expect(html).toContain(c.days_left_in_window < 0 ? `${-c.days_left_in_window} days ago` : `${c.days_left_in_window} days left`);
      expect(flags).toEqual(id === "T3" ? ["past_window"] : []);
      expect(html).toContain("Information, not legal advice.");
    } else {
      expect(amounts["next-slab"]).toBe(c.next_slab_starts ? longDate(c.next_slab_starts.date) : undefined);
      if (c.next_slab_starts) expect(html).toContain(`In ${c.next_slab_starts.days_from_as_of} days`);
      expect(html).toContain("These figures use the terms printed on your letter.");
      expect(html).not.toMatch(/Pawnbrokers|legal advice/);
    }
    expect(asOfs).toHaveLength(Object.keys(amounts).length);
    for (const line of asOfs) expect(line).toContain("As of 25 December 2026");
    expect(screen(draft, "ta").amounts.total).toBe(amounts.total);
  });
  test("L1 shows what paying before the next slab saves", () => {
    // 120000 x 16% x 90/365 = 4734.25 and 120000 x 20% x 91/365 = 5983.56, worked out by hand.
    const { amounts, html } = screen(draftOf("L1"));
    expect(html).toContain("₹4,734.25");
    expect(html).toContain("₹5,983.56");
    expect(amounts.saving).toBe("₹1,249.31");
  });
});

describe("nothing is worked out until every field is settled", () => {
  const T1 = draftOf("T1");
  const withField = (name: string, value: string, more = {}) => ({ ...T1, fields: { ...T1.fields, [name]: { value, source: null, ...more } } });
  const issues = (draft: Draft) => { const c = confirmDraft(draft, AS_OF); return c.ok ? {} : c.issues; };

  test("each missing field blocks", () => {
    for (const name of Object.keys(T1.fields)) expect(issues(withField(name, ""))).toEqual({ [name]: "missing" });
    expect(issues({ ...draftOf("L1"), rows: [] })).toEqual({ rows: "no_rows" });
    expect(issues(draftOf("T5"))).toEqual({ licence_no: "missing" });
  });
  test("'not on the paper' is accepted only where no figure depends on it", () => {
    expect(issues(withField("licence_no", "", { absent: true }))).toEqual({});
    for (const name of ["pawn_date", "principal", "rate_number", "rate_unit", "interest_rule"])
      expect(issues(withField(name, "", { absent: true }))).toEqual({ [name]: "missing" });
  });
  test("unclear or impossible values block", () => {
    expect(issues(withField("pawn_date", "31/02/2026"))).toEqual({ pawn_date: "unreadable" });
    expect(issues(withField("pawn_date", "26/12/2026"))).toEqual({ pawn_date: "after_today" });
    expect(issues(withField("principal", "0"))).toEqual({ principal: "bad_amount" });
    expect(issues(withField("rate_number", "0"))).toEqual({ rate_number: "bad_amount" });
    const L1 = draftOf("L1");
    expect(issues({ ...L1, rows: [...L1.rows].reverse() })).toEqual({ rows: "slab_order" });
    expect(issues({ ...L1, fields: { ...L1.fields, processing_fee: { value: "130000", source: null } } })).toEqual({ processing_fee: "fee_too_big" });
  });
  test("without the back, the person must pick how interest is counted", () => {
    const front = draftFromRead("pawn_ticket", { ...saved.T1, interest_rule: { value: null, source_text: null } });
    expect(issues(front)).toEqual({ interest_rule: "missing" });
  });
  test("the convention is suggested only when exactly one fits", () => {
    for (const id of ["T1", "T2", "T3", "T4", "T5"]) {
      const { interest_rule_on_back_ta: ta, interest_rule_on_back_en: en } = doc(id).fields;
      expect([ta, en].map(conventionFrom), id).toEqual([doc(id).computed.interest_rule, doc(id).computed.interest_rule]);
    }
    expect(conventionFrom("Interest as per rules")).toBeNull();
    expect(conventionFrom("Half month up to 15 days. 365 days a year")).toBeNull();
  });
  test("changing the type keeps only what both papers share", () => {
    const letter = changeKind(T1, "gold_loan_letter");
    expect(letter.fields.loan_date).toEqual(T1.fields.pawn_date);
    expect(issues(letter)).toEqual({ processing_fee: "missing", rows: "no_rows" });
    expect(changeKind(letter, "pawn_ticket").fields.pawn_date).toEqual(T1.fields.pawn_date);
  });
});

describe("agreed redemption period", () => {
  const T3 = draftOf("T3");
  const agreed = (agreedMonths: string) => ({ ...T3, answers: { ...T3.answers, agreedMonths } });
  test("replaces 1 year + 7 days, for the deadline and the past-window flag", () => {
    const { amounts, flags, html } = screen(agreed("24"));
    expect(amounts.deadline).toBe("10 November 2027");
    expect(flags).toEqual([]);
    expect(html).toContain("agreed period of 24 months that you entered");
    expect(html).not.toContain("within one year");
  });
  test("12 months or less is refused, because it could only shorten the time the law gives", () => {
    for (const months of ["12", "6", "0", "121"]) expect(confirmDraft(agreed(months), AS_OF)).toEqual({ ok: false, issues: { "answers.agreedMonths": "agreed_too_short" } });
    expect(confirmDraft(agreed("two years"), AS_OF)).toMatchObject({ issues: { "answers.agreedMonths": "unreadable" } });
    expect(redemption("2025-11-10", AS_OF, 12)).toEqual({ ok: false, problem: "invalid_input" });
  });
});

test("the optional answers raise the M02 flags on screen", () => {
  const T1 = draftOf("T1");
  const { flags } = screen({ ...T1, answers: { ...T1.answers, received: "44,000", extraCharges: "Rs. 200", hasEnglish: "no" } });
  expect(flags).toEqual(["paid_less_than_ticket", "extra_charges", "ticket_language"]);
});

test("today is the date in India", () => {
  expect(todayInIndia(new Date("2026-12-24T18:29:59Z"))).toBe("2026-12-24");
  expect(todayInIndia(new Date("2026-12-24T18:30:00Z"))).toBe("2026-12-25");
});
