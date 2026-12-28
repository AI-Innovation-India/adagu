/** Covering personal details on the phone, and hiding personal numbers that were read all the same. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ConfirmForm } from "../components/confirm_form";
import { CoverPhoto } from "../components/cover_photo";
import { LangProvider } from "../components/lang";
import { Reading } from "../components/reading";
import { SiteProvider } from "../components/site";
import { boxFrom, dragged, finishPhoto, grabAt, HANDLE, handleStyle, isCovered, type Box } from "../lib/app/cover";
import { draftFromRead, neededUnread } from "../lib/app/draft";
import { readPhotos, shrink } from "../lib/app/photo";
import { T } from "../lib/app/strings";
import { toDocument } from "../lib/documents/schemas";
import { MASK, maskText } from "../lib/rules/mask";

vi.mock("next/navigation", () => ({ usePathname: () => "/scan", useRouter: () => ({}) }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Made-up phone and ID numbers are written with a "_" inside, so that scripts/check_private never has to tell them from real ones. */
const made = (text: string) => text.replaceAll("_", "");

const [W, H] = [100, 80];
/** A canvas of one letter a pixel: p for the photo, # for black. Its "JPEG" is the letters. */
let paints: () => boolean;
function phone() {
  paints = () => true;
  vi.stubGlobal("createImageBitmap", async () => ({ width: W, height: H, close: () => {} }));
  vi.stubGlobal("document", { createElement: () => {
    const canvas = { width: 0, height: 0, px: [] as string[], getContext: () => context, toBlob: (done: (b: Blob | null) => void, type: string) => done(paints() ? new Blob([canvas.px.join("")], { type }) : null) };
    const context = {
      fillStyle: "", imageSmoothingQuality: "",
      drawImage: () => { canvas.px = Array<string>(canvas.width * canvas.height).fill("p"); },
      fillRect: (x: number, y: number, w: number, h: number) => {
        for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (r >= 0 && r < canvas.height && c >= 0 && c < canvas.width) canvas.px[r * canvas.width + c] = context.fillStyle === "#000" ? "#" : "w";
      },
    };
    return canvas;
  } });
}
const FILE = new Blob(["the original file, with a face and a phone number"]);
const BOX = { x: 0.1, y: 0.25, w: 0.305, h: 0.5 };

describe("the photo", () => {
  beforeEach(phone);
  test("the boxes are pixels of the photo, rounded outwards, and nothing else changes", async () => {
    const photo = await finishPhoto(FILE, await shrink(FILE), [BOX, { x: 0.9, y: 0.9, w: 0.1, h: 0.1 }]);
    const px = await photo.text();
    const black = (x: number, y: number) => (x >= 10 && x < 41 && y >= 20 && y < 60) || (x >= 90 && y >= 72);
    expect(px).toBe(Array.from({ length: W * H }, (_, i) => (black(i % W, Math.floor(i / W)) ? "#" : "p")).join(""));
    expect(isCovered(photo)).toBe(true);
  });
  test("Skip goes on with the very photo that was used before this step existed", async () => {
    const shrunk = await shrink(FILE);
    expect(await finishPhoto(FILE, shrunk, [])).toBe(shrunk);
    expect(isCovered(shrunk)).toBe(false);
  });
  test("if the boxes cannot be painted it fails, and gives no photo at all", async () => {
    const shrunk = await shrink(FILE);
    paints = () => false;
    await expect(finishPhoto(FILE, shrunk, [BOX])).rejects.toMatchObject({ problem: "photo_unreadable" });
  });
  test("with boxes, only the covered photo is ever uploaded, retries included", async () => {
    vi.useFakeTimers();
    try {
      const shrunk = await shrink(FILE);
      const photo = await finishPhoto(FILE, shrunk, [BOX]);
      const [plain, wanted] = [await shrunk.text(), await photo.text()];
      const sent: string[] = [];
      vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        if (init?.body instanceof FormData) {
          for (const value of init.body.values()) if (value instanceof Blob) sent.push(await value.text());
          if (sent.length === 1) throw new TypeError("Failed to fetch");
          return Response.json({ id: "job" }, { status: 202 });
        }
        if (url === "/api/vision/job") return Response.json({ state: "done", document: toDocument("pawn_ticket", { principal: { value: "45,000", source_text: null } }) });
        return new Response(null, { status: 204 });
      });
      const read = readPhotos("pawn_ticket", [photo]);
      await vi.advanceTimersByTimeAsync(20_000);
      await read;
      expect(sent).toEqual([wanted, wanted]);
      expect(sent).not.toContain(plain);
      expect(sent.join()).not.toContain("original");
    } finally { vi.useRealTimers(); }
  });
});

describe("what is on the screen is what is uploaded", () => {
  beforeEach(phone);
  test.each([[320, 304], [360, 344]])("on a %i px phone: drawn, resized and moved boxes land on the same part of the full-size photo", async (_, width) => {
    const shown = { width, height: width * H / W };
    const thin = boxFrom({ x: 30, y: 40 }, { x: 130, y: 40 }, shown)!;
    const wide = dragged(thin, "resize", { x: 40, y: 9 }, shown);
    const boxes = [dragged(wide, "move", { x: 25, y: 60 }, shown), boxFrom({ x: 200, y: 10 }, { x: 260, y: 22 }, shown)!];
    // Where the finger left them, in screen pixels: left, top, right, bottom.
    const seen = [[55, 97, 195, 112], [200, 10, 260, 22]];
    boxes.forEach((b, i) => [b.x * width, b.y * shown.height, (b.x + b.w) * width, (b.y + b.h) * shown.height].forEach((n, side) => expect(n).toBeCloseTo(seen[i]![side]!, 6)));
    const px = await (await finishPhoto(FILE, await shrink(FILE), boxes)).text();
    const scale = W / width; // from the screen to the photo
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const touched = seen.some(([l, t, r, b]) => x + 1 > l! * scale && x < r! * scale && y + 1 > t! * scale && y < b! * scale);
      expect(px[y * W + x], `${x},${y}`).toBe(touched ? "#" : "p");
    }
  });
});

describe("changing a box", () => {
  const shown = { width: 300, height: 200 };
  const box: Box = { x: 0.2, y: 0.3, w: 0.4, h: 0.05 }; // 60 to 180 across, 60 to 70 down
  const px = (b: Box) => [b.x * 300, b.y * 200, b.w * 300, b.h * 200].map((n) => Math.round(n * 1000) / 1000);
  test("the corner follows the finger, down to 6 px and out to the edge; the other corner stays", () => {
    expect(px(dragged(box, "resize", { x: 15, y: 7 }, shown))).toEqual([60, 60, 135, 17]);
    expect(px(dragged(box, "resize", { x: -500, y: -500 }, shown))).toEqual([60, 60, 6, 6]);
    expect(px(dragged(box, "resize", { x: 500, y: 500 }, shown))).toEqual([60, 60, 240, 140]);
  });
  test("the middle moves it, in the same size, and never out of the photo", () => {
    expect(px(dragged(box, "move", { x: -13, y: 21 }, shown))).toEqual([47, 81, 120, 10]);
    expect(px(dragged(box, "move", { x: -500, y: 500 }, shown))).toEqual([0, 190, 120, 10]);
  });
  test("a finger takes the handle, the middle, or nothing", () => {
    const at = (x: number, y: number, selected: number | null = 0, boxes = [box]) => grabAt({ x, y }, boxes, selected, shown);
    expect(at(190, 80)).toEqual({ how: "resize", index: 0 });
    expect(at(120, 65)).toEqual({ how: "move", index: 0 });
    expect(at(120, 73)).toEqual({ how: "move", index: 0 }); // just beside a thin one
    expect(at(120, 77)).toBeNull(); // the next line of print
    expect([at(190, 80, null), at(120, 73, null)]).toEqual([null, null]); // no handle unless selected
    expect(at(120, 65, null)).toEqual({ how: "move", index: 0 });
    expect(at(120, 65, null, [box, box])).toEqual({ how: "move", index: 1 }); // the one on top
  });
  test("the smallest box can be both moved and resized, and at the edge the handle stays on the photo", () => {
    const small = boxFrom({ x: 100, y: 100 }, { x: 106, y: 106 }, shown)!;
    expect(px(small)).toEqual([100, 100, 6, 6]);
    expect(grabAt({ x: 101, y: 101 }, [small], 0, shown)).toEqual({ how: "move", index: 0 });
    expect(grabAt({ x: 116, y: 116 }, [small], 0, shown)).toEqual({ how: "resize", index: 0 });
    const edge = dragged(box, "move", { x: 500, y: 0 }, shown);
    expect(grabAt({ x: 300 - HANDLE + 1, y: 80 }, [edge], 0, shown)).toEqual({ how: "resize", index: 0 });
    expect(handleStyle(edge).left).toContain(`100% - ${HANDLE}px`);
  });
});

describe("dragging", () => {
  const shown = { width: 200, height: 100 };
  const px = (b: ReturnType<typeof boxFrom>) => b && [b.x * 200, b.y * 100, b.w * 200, b.h * 100].map(Math.round);
  test("any direction gives the same box, and it stays inside the photo", () => {
    expect(px(boxFrom({ x: 20, y: 10 }, { x: 120, y: 60 }, shown))).toEqual([20, 10, 100, 50]);
    expect(px(boxFrom({ x: 120, y: 60 }, { x: 20, y: 10 }, shown))).toEqual([20, 10, 100, 50]);
    expect(px(boxFrom({ x: 150, y: 50 }, { x: 900, y: -40 }, shown))).toEqual([150, 0, 50, 50]);
  });
  test("a level swipe is 6 px high, also at the edge; a tap makes nothing", () => {
    expect(px(boxFrom({ x: 20, y: 50 }, { x: 120, y: 50 }, shown))).toEqual([20, 47, 100, 6]);
    expect(px(boxFrom({ x: 20, y: 100 }, { x: 120, y: 99 }, shown))).toEqual([20, 94, 100, 6]);
    expect(boxFrom({ x: 20, y: 50 }, { x: 24, y: 52 }, shown)).toBeNull();
  });
});

describe("personal numbers in what was read (all made up)", () => {
  test.each([
    ["Aadhaar", made("ஆதார் 12_34 56_78 9012"), `ஆதார் ${MASK}`],
    ["Aadhaar with hyphens", made("UID: 12_34-56_78-9012."), `UID: ${MASK}.`],
    ["Aadhaar together", made("Aadhaar:12345_6789012"), `Aadhaar:${MASK}`],
    ["Aadhaar in Tamil digits", made("ஆதார் ௧௨_௩௪ ௫௬_௭௮ ௯௦௧௨"), `ஆதார் ${MASK}`],
    ["PAN", "PAN ABCDE1234F, Salem", `PAN ${MASK}, Salem`],
    ["PAN in small letters", "pan abcde1234f", `pan ${MASK}`],
    ["mobile", made("Cell 98765_43210"), `Cell ${MASK}`],
    ["two mobiles", made("Ph: 98765_43210/61234_56789"), `Ph: ${MASK}/${MASK}`],
    ["mobile with a space", made("போன் 98_765 43210"), `போன் ${MASK}`],
    ["mobile with +91", made("+91 98_765 43210"), MASK],
    ["mobile with +91 together", made("+91987_6543210"), MASK],
    ["mobile in threes", "987-654-3210", MASK],
    ["account", made("A/c No 00112_233445566"), `A/c No ${MASK}`],
    ["account of nine digits", "A/c 123456789", `A/c ${MASK}`],
    ["account in fours", made("12_34 56_78 90_12 3456"), MASK],
  ])("%s is hidden", (_, text, hidden) => expect(maskText(text)).toBe(hidden));
  test.each(["Date 02/01/2026", "02-01-2026", "₹1,24,471.23", "Rs. 45,000/-", "T-10245", "TKT NO 4821", "90 days 13.50%", made("16/01/20_26 10_00 2000"), "18.500 g 17.250 g", "PIN 636001", "வட்டி 1.5%"])("%s is left alone", (text) =>
    expect(maskText(text)).toBe(text));

  const f = (value: string, source_text: string | null = value) => ({ value, source_text });
  test("the loan's own numbers stay, and the same line's phone number goes", () => {
    const read = toDocument("gold_loan_letter", {
      lender: f(made("Demo Finance 98765_43210")),
      loan_no: f(made("11223_3445566"), made("Loan No 11223_3445566 Mobile 98765_43210")),
      loan_date: f("02/01/2026"), principal: f("65000", made("Loan Amount 65_000 12000")),
      default_clause: f(made("Pay loan 11_22 33_44 5566 or call 98_765 43210. PAN ABCDE1234F.")),
      rate_slabs: [{ day_limit: "90 days", rate_number: "12", rate_unit: "p.a.", source_text: made("90 days 12 p.a. 12_34 56_78 9012") }],
    });
    expect([read.lender.value, read.loan_no, read.loan_date.value, read.principal]).toEqual([`Demo Finance ${MASK}`, f(made("11223_3445566"), made(`Loan No 11223_3445566 Mobile ${MASK}`)), "02/01/2026", f("65000", made("Loan Amount 65_000 12000"))]);
    expect(read.default_clause.value).toBe(made(`Pay loan 11_22 33_44 5566 or call ${MASK}. PAN ${MASK}.`));
    expect(read.rate_slabs[0]!.rate_number).toEqual(f("12", `90 days 12 p.a. ${MASK}`));
  });
  test("a long number inside a longer loan number stays", () =>
    expect(toDocument("gold_loan_letter", { loan_no: f(made("GL/2026/12345_67890"), made("Loan No: GL/2026/12345_67890")) }).loan_no).toEqual(f(made("GL/2026/12345_67890"), made("Loan No: GL/2026/12345_67890"))));
  test("a number the paper calls Aadhaar or phone is hidden even if it was read as the ticket number", () => {
    for (const [value, line] of [[made("12_34 56_78 9012"), made("Aadhaar No: 12_34 56_78 9012")], [made("98765_43210"), made("செல் : 98765_43210")], ["ABCDE1234F", "PAN ABCDE1234F"]] as const)
      expect(toDocument("pawn_ticket", { ticket_no: f(value, line) }).ticket_no.value).toBe(MASK);
  });

  test("through the server's route: hidden in the reply, and in no log line", async () => {
    const logged: string[] = [];
    for (const l of ["info", "log", "warn", "error"] as const) vi.spyOn(console, l).mockImplementation((...a) => void logged.push(a.join(" ")));
    vi.stubEnv("SARVAM_API_KEY", "test-key"); vi.stubEnv("DEMO_ONLY", "");
    const personal = [made("12_34 56_78 9012"), "ABCDE1234F", made("98765_43210"), made("00112_233445566")];
    vi.stubGlobal("fetch", async (url: string) => Response.json(url.endsWith("/status") ? { status: "completed" } : { result: { ticket_no: f("4821"), shop: f("Demo Bankers", `Demo Bankers ${personal.join(", ")}`), interest_rule: f(`Interest by part of a month. ${personal.join(" ; ")}`) } }));
    const { jobToken } = await import("../lib/app/job_token");
    const { GET } = await import("../app/api/vision/[id]/route");
    const response = await GET(new Request("http://localhost/", { headers: { "x-real-ip": "cover-1" } }), { params: Promise.resolve({ id: jobToken("pawn_ticket", "job-1") }) });
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).toContain("4821");
    expect(logged.length).toBeGreaterThan(0);
    for (const number of personal) for (const out of [text, logged.join("\n")]) expect(out).not.toContain(number);
    // What is shown, spoken and saved is made from this reply alone.
    expect(JSON.stringify(draftFromRead("pawn_ticket", JSON.parse(text).document))).not.toMatch(/\d{9}|ABCDE/);
  });
});

describe("a needed detail that was not read", () => {
  const good = { shop: "Demo Pawn Brokers", licence_no: "12/2020", ticket_no: "4821", interest_rule: "Interest for part of a month is charged as a full month", pawn_date: "02/01/2026", principal: "45,000", rate_number: "2", rate_unit: "per month" };
  const draft = (over: Record<string, string | null> = {}) =>
    draftFromRead("pawn_ticket", toDocument("pawn_ticket", Object.fromEntries(Object.entries({ ...good, ...over }).map(([name, value]) => [name, { value, source_text: value }]))));
  const page = (over: Record<string, string | null>, covered: boolean) =>
    renderToStaticMarkup(<LangProvider><SiteProvider demoOnly={false}><ConfirmForm initial={draft(over)} initialOwner="" photos={[]} covered={covered} asOf="2026-12-25" onConfirm={() => {}} /></SiteProvider></LangProvider>);
  test.each(["pawn_date", "principal", "rate_number", "rate_unit"])("%s", (name) => {
    expect(neededUnread(draft({ [name]: null }))).toBe(true);
    expect(page({ [name]: null }, true)).toContain(T.coverCheck.ta);
    expect(page({ [name]: null }, false)).not.toContain(T.coverCheck.ta); // nothing was covered: as before
  });
  test("not asked when all were read, or when only the shop is missing", () => {
    expect(page({}, true)).not.toContain(T.coverCheck.ta);
    expect(page({ shop: null }, true)).not.toContain(T.coverCheck.ta);
  });
  test("a letter's rate is in its table", () => {
    const letter = (rows: object[]) => neededUnread(draftFromRead("gold_loan_letter", toDocument("gold_loan_letter", { loan_date: { value: "02/01/2026" }, principal: { value: "45,000" }, rate_slabs: rows })));
    expect([letter([]), letter([{ day_limit: "90 days", rate_unit: "p.a." }]), letter([{ day_limit: "90 days", rate_number: "12", rate_unit: "p.a." }])]).toEqual([true, true, false]);
  });
  test("nothing found at all: the same question, only for a covered photo", () => {
    const failed = (covered: boolean) => renderToStaticMarkup(<LangProvider><Reading covered={covered} reader={{ problem: "nothing_found", progress: { step: "reading", retrying: false }, again: () => {} }} /></LangProvider>);
    expect([failed(true).includes(T.coverCheck.ta), failed(false).includes(T.coverCheck.ta)]).toEqual([true, false]);
  });
});

test("the step's words", () => {
  const html = renderToStaticMarkup(<LangProvider><CoverPhoto file={FILE} shrunk={FILE} label="x" onDone={() => {}} /></LangProvider>);
  expect(html).toContain("தனிப்பட்ட விவரங்களை மறை");
  expect(html).toContain("பெயர், முகவரி, போன், ஆதார், கணக்கு எண், கையெழுத்து, புகைப்படம். தொகை, தேதி, வட்டியை மறைக்க வேண்டாம்.");
  expect([T.cover.en, T.coverHint.en]).toEqual(["Cover personal details", "Name, address, phone, Aadhaar, account number, signature, photo. Don't cover the amount, date or rate."]);
});
