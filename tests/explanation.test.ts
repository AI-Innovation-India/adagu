import { readFileSync } from "node:fs";
import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";
import { POST as explain } from "../app/api/explain/route";
import { POST as speak } from "../app/api/speak/route";
import { forgetClips } from "../lib/app/voice_clips";
import { confirmDraft, draftFromRead } from "../lib/app/draft";
import { resultFor } from "../lib/app/result";
import { checkSentences, explainBody, explanationFor, fillIn, notesSpeech, REQUIRED, resultSummary, templateSentences } from "../lib/rules/explanation";
import { LAWS, LEGAL_NOTICE } from "../lib/rules/laws";
import { spokenDate, spokenDays, spokenRupees, spokenText, tamilNumber } from "../lib/rules/tamil_numbers";
import { splitText } from "../lib/sarvam/tts";
import { TEMPLATES, type ExplainCase } from "../lib/rules/templates_ta";
import { reviewDocument } from "../scripts/tamil_review_doc";

vi.mock("@vercel/functions", () => ({ getCache: () => { throw new Error("off Vercel"); } }));

const key = JSON.parse(readFileSync("data/samples/testset/answer_key.json", "utf8")) as { documents: any[] };
const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8")).documents as Record<string, any>;
const saved = { ...read("m00_photographed_extract"), ...read("letters_extract") };
function result(id: string, asOf = "2026-12-25") {
  const c = confirmDraft(draftFromRead(id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter", saved[id]), asOf);
  if (!c.ok) throw new Error("not confirmed");
  const r = resultFor(c.facts, asOf);
  if (!r.ok) throw new Error(r.problem);
  return r.result;
}
const explained = (id: string, asOf?: string) => explanationFor(result(id, asOf))!;
const cases = Object.keys(TEMPLATES) as ExplainCase[];

describe("numbers in Tamil words", () => {
  test("agree with the amounts in words printed on the synthetic documents", () => {
    let compared = 0;
    for (const { fields: f } of key.documents) {
      const printed: string | undefined = f.principal_in_words_ta ?? f.principal_in_words.split(" / ")[1];
      if (!printed) continue;
      compared++;
      expect(`${tamilNumber(f.principal)} ரூபாய் மட்டும்`).toBe(printed);
    }
    expect(compared).toBe(6);
  });
  test.each([
    [0, "பூஜ்ஜியம்"], [11, "பதினொன்று"], [21, "இருபத்தொன்று"], [24, "இருபத்து நான்கு"], [99, "தொண்ணூற்றொன்பது"], [101, "நூற்று ஒன்று"],
    [900, "தொள்ளாயிரம்"], [2026, "இரண்டாயிரத்து இருபத்தாறு"], [11_000, "பதினோராயிரம்"], [100_000, "ஒரு லட்சம்"], [2_100_000, "இருபத்தொரு லட்சம்"], [10_100_000, "ஒரு கோடியே ஒரு லட்சம்"],
  ])("%d", (n, words) => expect(tamilNumber(n)).toBe(words));
  test("no two numbers sound the same, and none has a digit", () => {
    const seen = new Set(Array.from({ length: 100_000 }, (_, n) => tamilNumber(n)));
    expect(seen.size).toBe(100_000);
    expect([...seen].every((w) => /^[\u0b80-\u0bff ]+$/.test(w) && !/[௦-௲]/.test(w))).toBe(true);
  });
  test("rupees, dates and days", () => {
    expect(spokenRupees(12447123)).toBe("ஒரு லட்சத்து இருபத்து நான்காயிரத்து நானூற்று எழுபத்தொரு ரூபாய் இருபத்து மூன்று பைசா");
    expect(spokenRupees(324000)).toBe("மூவாயிரத்து இருநூற்று நாற்பது ரூபாய்");
    expect(spokenRupees(5)).toBe("ஐந்து பைசா");
    expect(spokenDate("2027-01-09")).toBe("இரண்டாயிரத்து இருபத்தேழு ஜனவரி ஒன்பதாம் தேதி");
    expect([1, 15].map(spokenDays)).toEqual(["ஒரு நாள்", "பதினைந்து நாட்கள்"]);
  });
});

describe("which case, with which values", () => {
  test.each([["T1", "ticket_open"], ["T2", "ticket_close"], ["T3", "ticket_past"], ["L1", "letter_next"], ["L2", "letter_next"], ["L3", "letter_top"]])("%s is %s", (id, name) => {
    const e = explained(id);
    expect(e.case).toBe(name);
    expect(Object.keys(e.values).sort()).toEqual([...REQUIRED[e.case]].sort());
    const { computed: c } = key.documents.find((d) => d.id === id);
    expect(e.values.TOTAL!.shown.replace(/[₹,]/g, "")).toBe(c.total_payable);
    expect(e.values.INTEREST!.shown.replace(/[₹,]/g, "")).toBe(c.interest_owed);
    for (const as of ["shown", "spoken"] as const) expect(fillIn(templateSentences(e.case), e, as)).not.toMatch(/[{}]/);
    expect(fillIn(templateSentences(e.case), e, "spoken")).not.toMatch(/\p{N}|₹/u);
  });
  test("the last day, and the day after", () => {
    expect(explained("T2", "2027-01-08").values.DAYS_LEFT!.shown).toBe("1 நாள்");
    expect(explained("T2", "2027-01-09").case).toBe("ticket_last_day");
    expect(explained("T2", "2027-01-10").case).toBe("ticket_past");
  });
  test("past the window: still redeemable, in the words of the law row, and never lost", () => {
    const text = fillIn(templateSentences("ticket_past"), explained("T3"), "shown");
    expect(text).toContain(LAWS.find((r) => r.id === "act-11-2")!.plain_ta);
    expect(text).not.toMatch(/இழந்|பறிபோ|பறிமுதல்/);
    expect(explanationFor(result("T3"), LAWS.map((r) => ({ ...r, verified: false })))).toBeNull();
  });
  test("nothing that names a person or a ticket is sent", () => {
    for (const id of ["T1", "T3", "L1"]) expect(Object.keys(explainBody(explained(id)))).toEqual(["case", "facts"]);
    expect(explainBody(explained("L1")).facts).toEqual({
      INTEREST: "₹4,471.23", TOTAL: "₹1,24,471.23", PAY_BY: "30 டிசம்பர் 2026", SAVE: "₹1,249.31", NEXT_RATE: "ஆண்டுக்கு 20%",
    });
  });
});

describe("what the play buttons on a result say", () => {
  const TAMIL_WORDS = /^[\u0b80-\u0bff .,;]+$/;
  test("a pawn ticket's summary ends with what waiting costs", () => {
    expect(resultSummary(result("T1"), "shown")).toMatch(/17 ஜனவரி 2027-க்குள் கட்டினால், ₹562\.50 மிச்சமாகும்\.$/);
    expect(resultSummary(result("T2"), "shown")).toMatch(/மீட்டுக்கொள்ளுங்கள்\. அதன் பிறகு கடை நகையை ஏலம் விடலாம்\.$/);
    expect(resultSummary(result("T2"), "shown")).not.toContain("ஒவ்வொரு மாதமும்");
    expect(resultSummary(result("T4"), "shown")).toMatch(/காத்திருக்கும் ஒவ்வொரு மாதமும் ₹1,272\.33 வட்டி கூடும்\.$/);
    expect(resultSummary(result("T3"), "shown")).toMatch(/இன்றே கட்டினால், ₹120\.00 மிச்சமாகும்\.$/);
    expect(resultSummary(result("T1"), "spoken")).toMatch(/பதினேழாம் தேதிக்குள் கட்டினால், ஐநூற்று அறுபத்திரண்டு ரூபாய் ஐம்பது பைசா மிச்சமாகும்\.$/);
    for (const id of Object.keys(saved).filter((x) => x !== "T5")) expect(resultSummary(result(id), "spoken"), id).toMatch(TAMIL_WORDS);
  });
  test("a letter says its saving once", () => expect(resultSummary(result("L1"), "shown")!.match(/மிச்சமாகும்/g)).toHaveLength(1));
  test("things to know: every flag and right, numbers in words, the notice last; none without flags", () => {
    const text = notesSpeech(result("T3"))!;
    for (const id of ["act-11-2", "act-12-4", "rule-12-7-v"]) expect(text).toContain(spokenText(LAWS.find((r) => r.id === id)!.plain_ta));
    expect(text).toContain("நாற்பத்தைந்து நாட்களுக்கு முன்பே");
    expect(text.endsWith(LEGAL_NOTICE.ta)).toBe(true);
    for (const id of ["T1", "T2", "T4", "L1", "L2", "L3"]) expect(notesSpeech(result(id)), id).toBeNull();
    const draft = draftFromRead("pawn_ticket", saved.T3);
    const c = confirmDraft({ ...draft, answers: { ...draft.answers, received: "11,900.50", extraCharges: "200", hasTamil: "no", hasEnglish: "no" } }, "2026-12-25");
    const all = c.ok && resultFor(c.facts, "2026-12-25");
    if (!all || !all.ok) throw new Error("not worked out");
    expect(all.result.notes.flags).toHaveLength(4);
    const longest = notesSpeech(all.result)!;
    expect(longest).toMatch(TAMIL_WORDS);
    expect(longest).toContain("பதினோராயிரத்து தொள்ளாயிரம் ரூபாய் ஐம்பது பைசா");
    expect(longest.length).toBeLessThan(1800); // the limit in app/api/speak
  });
  test("numbers inside text", () => expect(spokenText("முடிந்து 1 நாள்; ₹1,24,471.23 குறைவு.")).toBe("முடிந்து ஒரு நாள்; ஒரு லட்சத்து இருபத்து நான்காயிரத்து நானூற்று எழுபத்தொரு ரூபாய் இருபத்து மூன்று பைசா குறைவு."));
});

const GOOD = ["இன்று வரை வட்டி {INTEREST}.", "மொத்தம் கட்ட வேண்டியது {TOTAL}.", "நகையை மீட்கக் கடைசித் தேதி {DEADLINE}.", "இன்னும் {DAYS_LEFT} இருக்கிறது."];
const PAST = ["கடைசித் தேதி {DEADLINE} முடிந்துவிட்டது.", "{STILL_REDEEMABLE}.", "இன்று வரை வட்டி {INTEREST}.", "மொத்தம் {TOTAL}."];
const NEXT = ["இன்று வரை வட்டி {INTEREST}.", "மொத்தம் {TOTAL}.", "{PAY_BY} அன்று கட்டினால் மிச்சம் {SAVE}.", "அதற்குப் பிறகு முழுக் காலத்துக்கும் வட்டி {NEXT_RATE}."];
const reason = (sentences: unknown, name: ExplainCase = "ticket_open") => { const c = checkSentences(name, sentences); return c.ok ? "ok" : c.reason; };
const swap = (i: number, text: string, from = GOOD) => from.map((s, j) => (i === j ? text : s));

describe("the check on the model's text", () => {
  test("good text passes, and so does every template", () => {
    expect([reason(GOOD), reason(PAST, "ticket_past"), reason(NEXT, "letter_next")]).toEqual(["ok", "ok", "ok"]);
    for (const name of cases) expect(reason(templateSentences(name), name), name).toBe("ok");
  });
  test("digits, Western or Tamil", () => {
    for (const digit of ["15", "௧௫", "௰", "१५", "½"]) expect(reason(swap(3, `இன்னும் {DAYS_LEFT} இருக்கிறது ${digit}.`)), digit).toBe("has_digit");
    expect(reason([...GOOD.slice(0, 3), "இன்னும் {DAYS_LEFT} இருக்கிறது, ₹500 கட்டுங்கள்."])).toBe("has_digit");
  });
  test("every number from 0 to 9999 as Tamil words", () => {
    const missed = Array.from({ length: 10_000 }, (_, n) => n).filter((n) => reason(swap(3, `இன்னும் {DAYS_LEFT} இருக்கிறது ${tamilNumber(n)}.`)) !== "has_number_word");
    expect(missed).toEqual([]);
  });
  test("number words in speech, with endings, or larger", () => {
    for (const word of ["ஒரு", "ரெண்டு", "மூணு", "நாலு", "அஞ்சு", "பத்தாம்", "பதினைந்தாயிரம்", "இரண்டாயிரத்து", "லட்சம்", "இலட்சத்தில்", "கோடி", "அரை", "பாதி", "நூறுக்கு", "ஐந்துக்குள்"])
      expect(reason(swap(3, `இன்னும் {DAYS_LEFT} இருக்கிறது, ${word} வாரம்.`)), word).toBe("has_number_word");
  });
  test("ordinary words that look like numbers are allowed", () =>
    expect(reason(swap(3, "இன்னும் {DAYS_LEFT} இருக்கிறது, காலம் உள்ளது, பத்திரமாக இருங்கள்."))).toBe("ok"));
  test("missing, unknown or invented placeholders", () => {
    GOOD.forEach((_, i) => expect(reason(swap(i, "நன்றி."))).toBe("missing_placeholder"));
    expect(reason(swap(3, "இன்னும் {DAYS_LEFT} இருக்கிறது {SAVE}."))).toBe("unknown_placeholder");
    expect(reason(swap(3, "இன்னும் {DAYS_LEFT} இருக்கிறது {PENALTY}."))).toBe("unknown_placeholder");
    expect(reason(PAST.filter((s) => !s.includes("STILL")), "ticket_past")).toBe("missing_placeholder");
  });
  test("placeholders used with the wrong meaning", () => {
    expect(reason(["இன்று வரை வட்டி {TOTAL}.", "மொத்தம் {INTEREST}.", GOOD[2], GOOD[3]])).toBe("placeholder_misused");
    expect(reason(swap(0, "இன்று வரை வட்டி {INTEREST}ஆகும்."))).toBe("placeholder_misused");
    expect(reason(swap(3, "இன்னும் {DAYS_LEFT} நாட்கள் இருக்கிறது."))).toBe("placeholder_misused");
    expect(reason(swap(2, "கடைசித் தேதி {DEADLINE} முடிந்துவிட்டது."))).toBe("placeholder_misused");
    expect(reason(swap(0, "கடைசித் தேதி {DEADLINE}.", PAST), "ticket_past")).toBe("placeholder_misused");
    expect(reason(["இன்று வரை வட்டி {INTEREST}.", "மொத்தம் {TOTAL}.", "முழுக் காலத்துக்கும் வட்டி {NEXT_RATE}; கட்டினால் மிச்சம் {SAVE}.", "{PAY_BY} அன்று கட்டுங்கள்."], "letter_next")).toBe("placeholder_misused");
  });
  test("claims about law or loss, other scripts, and wrong shapes", () => {
    for (const claim of ["நகையை இழப்பீர்கள்", "நகை ஏலம் போகும்", "பிறகு மீட்க முடியாது", "சட்டம் சொல்கிறது"]) expect(reason(swap(3, `இன்னும் {DAYS_LEFT} இருக்கிறது, ${claim}.`)), claim).toBe("forbidden_claim");
    expect(reason(swap(3, "இன்னும் {DAYS_LEFT} left."))).toBe("not_plain_tamil");
    expect(reason(swap(0, "இன்று வரை வட்டி {INTEREST} ரூபாய்."))).toBe("not_plain_tamil");
    expect(reason([...GOOD, "நன்றி."])).toBe("wrong_shape");
    for (const bad of [null, "text", [1, 2, 3], undefined]) expect(reason(bad)).toBe("wrong_shape");
  });
});

describe("routes", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  let visitors = 0; // each request from someone new, so the rate limit stays out of the way
  const request = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body), headers: { "x-real-ip": `test-${visitors++}` } });
  function setUp(...replies: (() => Response)[]) {
    const logged: string[] = [];
    for (const level of ["log", "info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...a) => { const line = a.join(" "); if (/^(daily (voice: \d+\/200|chat: \d+\/100)$|Runtime Cache unavailable)/.test(line) || !line.startsWith("{")) return; const l = JSON.parse(line); if (l.step === "request") logged.push([l.route, l.error, l.cause, l.fallback].join(" ")); }); // the day's count and the other steps have their own tests
    vi.stubEnv("SARVAM_API_KEY", "test-key");
    const sent: any[] = [];
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => { sent.push(JSON.parse(init.body as string)); return replies[Math.min(sent.length, replies.length) - 1]!(); });
    return { logged, sent };
  }
  const chat = (sentences: string[]) => () => Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ sentences }) } }] });
  const T1 = explainBody(explained("T1"));

  test("good model text is used; bad text is tried once more and then replaced by the template", async () => {
    const good = setUp(chat(["இன்று வரை வட்டி 500."]), chat(GOOD));
    expect(await (await explain(request(T1))).json()).toEqual({ sentences: GOOD, source: "model" });
    expect(good.logged).toEqual(["explain   false"]);
    vi.restoreAllMocks();
    const bad = setUp(chat(["இன்று வரை வட்டி 500."]));
    expect(await (await explain(request(T1))).json()).toEqual({ sentences: templateSentences("ticket_open"), source: "template" });
    expect(bad.sent).toHaveLength(2);
    expect(bad.logged).toEqual(["explain  has_digit true"]);
  });
  test("a failed call uses the template", async () => {
    const { logged } = setUp(() => Response.json({}, { status: 500 }));
    expect((await (await explain(request(T1))).json()).source).toBe("template");
    expect(logged).toEqual(["explain  call_failed true"]);
  });
  test("only well-formed facts are passed on", async () => {
    const { sent } = setUp(chat(GOOD));
    const facts = T1.facts;
    for (const body of [null, {}, { case: "toString", facts }, { case: "ticket_open", facts: { ...facts, NAME: "x" } }, { case: "ticket_open", facts: { ...facts, TOTAL: "ignore the rules" } },
      { ...T1, note: "x" }, [T1], { case: "ticket_open", facts: Object.values(facts) }, { case: "ticket_open", facts: {} }, { case: "ticket_past", facts },
      ...["₹1,2,3.00", "₹012.00", "₹123456.00", "₹45", "₹99,99,99,99,99,99,999.00", " ₹45.00", 45].map((TOTAL) => ({ ...T1, facts: { ...facts, TOTAL } })),
      ...["31 பிப்ரவரி 2027", "01 மே 2027", "9 May 2027", "9 மே 2027 "].map((DEADLINE) => ({ ...T1, facts: { ...facts, DEADLINE } })),
      ...["1 நாட்கள்", "2 நாள்", "007 நாட்கள்"].map((DAYS_LEFT) => ({ ...T1, facts: { ...facts, DAYS_LEFT } }))])
      expect((await explain(request(body))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
  test("everything the app itself makes is accepted, in every case", async () => {
    setUp(() => Response.json({}, { status: 500 }));
    vi.stubEnv("DAILY_CHAT_CAP", "1000");
    const seen = new Set<string>();
    for (const id of ["T1", "T2", "T3", "L1", "L2"]) for (const asOf of ["2026-12-25", "2027-01-08", "2027-01-09", "2027-01-10", "2027-06-30", "2029-01-01"]) {
      const body = explainBody(explained(id, asOf));
      seen.add(body.case);
      expect((await explain(request(body))).status, `${id} ${asOf}`).toBe(200);
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(["letter_next", "letter_top", "ticket_last_day", "ticket_open", "ticket_past"]));
  });
  describe("speak", () => {
    beforeEach(forgetClips);
    const text = fillIn(templateSentences("ticket_open"), explained("T1"), "spoken");
    const audio = (body: string) => () => Response.json({ audios: [Buffer.from(body).toString("base64")] });
    const refused = (status: number) => () => Response.json({ error: { code: "invalid_request_error" } }, { status });
    async function play(model: string, ...replies: (() => Response)[]) {
      const seen = setUp(...replies);
      vi.stubEnv("SARVAM_TTS_MODEL", model); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice");
      const response = await speak(request({ text }));
      return { ...seen, status: response.status, path: response.headers.get("x-voice"), body: await response.text() };
    }
    test("empty: public only, and words only", async () => {
      const r = await play("", audio("public"));
      expect([r.status, r.path, r.body]).toEqual([200, "public", "public"]);
      expect(r.sent).toHaveLength(1);
      expect(r.sent[0]).toMatchObject({ text, model: "bulbul:v4-flash", language_code: "ta-IN", enable_preprocessing: false });
      expect(r.logged).toEqual(["speak   false"]);
    });
    test("a wrong value: falls back to public, and the value is not logged", async () => {
      const r = await play("wrong-model", refused(400), audio("public"));
      expect([r.status, r.path, r.body]).toEqual([200, "public", "public"]);
      expect(r.sent.map((s) => s.model)).toEqual(["wrong-model", "bulbul:v4-flash"]);
      expect(r.logged).toEqual(["speak   true"]);
    });
    test("a working value: preview, with no public call", async () => {
      const r = await play("some-model", audio("preview"));
      expect([r.status, r.path, r.body]).toEqual([200, "preview", "preview"]);
      expect(r.sent).toHaveLength(1);
      expect(r.sent[0]).toMatchObject({ model: "some-model", speaker: "made-up-voice" });
      expect(r.logged).toEqual(["speak   false"]);
    });
    test("a model with no voice set: public only", async () => {
      const { sent } = setUp(audio("public"));
      vi.stubEnv("SARVAM_TTS_MODEL", "some-model"); vi.stubEnv("SARVAM_TTS_VOICE", "");
      expect((await speak(request({ text }))).headers.get("x-voice")).toBe("public");
      expect(sent.map((s) => [s.model, s.speaker])).toEqual([["bulbul:v4-flash", "thenmozhi_ta_customer"]]);
    });
    test("no answer in 10 seconds: falls back to public", async () => {
      const limits: number[] = [];
      vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => { limits.push(ms); return ms === 10_000 ? AbortSignal.abort(new DOMException("late", "TimeoutError")) : new AbortController().signal; });
      setUp(audio("public"));
      vi.stubEnv("SARVAM_TTS_MODEL", "slow-model"); vi.stubEnv("SARVAM_TTS_VOICE", "made-up-voice");
      vi.stubGlobal("fetch", async (_: string, init: RequestInit) => { init.signal!.throwIfAborted(); return audio("public")(); });
      expect((await speak(request({ text }))).headers.get("x-voice")).toBe("public");
      expect(limits).toEqual([10_000, 30_000]);
    });
    test("both fail: an error, never silence", async () => {
      const r = await play("some-model", refused(500));
      expect([r.status, r.path]).toEqual([502, null]);
      expect(r.logged).toEqual(["speak speech_failed sarvam_error true"]);
    });
    test("text that is not Tamil words is refused", async () => {
      const { sent } = setUp(audio("public"));
      for (const bad of ["வட்டி 500", "வட்டி ௫", "hello", "", "அ".repeat(1801)]) expect((await speak(request({ text: bad }))).status).toBe(400);
      expect(sent).toHaveLength(0);
    });
    test("long text is split between sentences and loses nothing", () => {
      const long = Array.from({ length: 12 }, (_, i) => `${"வட்டி ".repeat(10 + i)}கூடும்.`).join(" ");
      const parts = splitText(long);
      expect(parts.length).toBeGreaterThan(1);
      expect(parts.every((p) => p.length <= 500 && p.endsWith("."))).toBe(true);
      expect(parts.join(" ")).toBe(long);
    });
  });
});

test("docs/tamil_review.md lists every template line as it is now", () => {
  expect(readFileSync("docs/tamil_review.md", "utf8").replace(/\r\n/g, "\n")).toBe(reviewDocument().text);
});
