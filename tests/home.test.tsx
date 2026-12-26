/** The home page: what it promises is true, and the share image and icon are in place. */
import { readFileSync, statSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, test, vi } from "vitest";
import { LangProvider } from "../components/lang";
import { SiteFooter, SiteProvider } from "../components/site";
import Home from "../app/page";
import NotFound from "../app/not-found";
import { exampleFigures } from "../lib/app/example";
import { formatRupees } from "../lib/rules/interest";
import { HOME, NOT_FOUND, T, type Lang } from "../lib/app/strings";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}) }));
const page = (lang: Lang, demoOnly = false) => renderToStaticMarkup(<LangProvider initial={lang}><SiteProvider demoOnly={demoOnly}><Home /><SiteFooter /></SiteProvider></LangProvider>);

describe("the home page", () => {
  test.each(["ta", "en"] as const)("in %s: the pitch and both buttons in both languages, then the sections", (lang) => {
    const html = page(lang);
    const hero = html.slice(0, html.indexOf('id="how"'));
    for (const text of [HOME.pitch, HOME.scan, HOME.sample]) for (const said of [text.ta, text.en]) expect(hero).toContain(said);
    expect(hero).toMatch(/href="\/scan".*href="\/demo"/s);
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const text of [...HOME.steps.map((s) => s.title), ...HOME.promises, ...HOME.products.map((p) => p.does), ...HOME.aboutText, ...HOME.privacyText, HOME.synthetic]) expect(html).toContain(text[lang]);
    expect(html).toContain(HOME.hackathon);
    expect(html).toContain('href="https://github.com/AI-Innovation-India/adagu"');
    for (const [, id] of html.matchAll(/href="\/#(\w+)"/g)) expect(html).toContain(`id="${id}"`);
  });
  test("with live reading off there is no scan button", () => expect(page("en", true)).not.toContain('href="/scan"'));
  test("does not say that a name is never sent, because a photo can show one", () => {
    const said = HOME.promises.map((p) => p.en).join(" ");
    expect(said).toContain("We never add your name to questions or voice. The photo itself goes to Sarvam, so you can cover your name.");
    expect(HOME.privacyText[0].en).toContain("a photo goes through our server to Sarvam AI");
  });
  test("the example is T1's own result, and opens it", () => {
    const { principalPaise, totalPaise, savingPaise, payBy, asOf } = exampleFigures();
    // By hand: 45,000 at 1.25% a month is 562.50 a month, and the fifth month has begun.
    expect([principalPaise, totalPaise, savingPaise, payBy, asOf]).toEqual([4_500_000, 4_781_250, 56_250, "2027-01-17", "2026-12-25"]);
    for (const lang of ["ta", "en"] as const) {
      const card = page(lang).match(/<a [^>]*href="\/demo\/T1".*?<\/a>/s)![0];
      for (const said of ["உதாரணம் / Example", ...[principalPaise, totalPaise, savingPaise].map(formatRupees)]) expect(card).toContain(said);
    }
    expect(readFileSync("components/example_card.tsx", "utf8")).not.toMatch(/\d,\d{3}/);
  });
  test("that nothing is stored on our server is said once, and an empty list of tickets is not shown", () => {
    expect(page("en").match(/on our server/g)).toHaveLength(1);
    expect(page("ta").match(/எங்கள் சர்வரில்/g)).toHaveLength(1);
    expect(page("en")).toContain("Adagu saves your tickets only on this phone.");
    expect(page("en")).toContain("keeps it for 45 days");
    expect(page("en")).not.toContain(T.myTickets.en);
  });
  test("a page that does not exist is in the language of the screen", () => {
    for (const lang of ["ta", "en"] as const) {
      const html = renderToStaticMarkup(<LangProvider initial={lang}><NotFound /></LangProvider>);
      for (const text of [NOT_FOUND.title, NOT_FOUND.text, NOT_FOUND.home, HOME.sample]) expect(html).toContain(text[lang]);
      expect(html).toMatch(/href="\/".*href="\/demo"/s);
    }
  });
  test("the share image and the icons have the right sizes, and are small enough for WhatsApp", async () => {
    for (const [file, width, height] of [["opengraph-image", 1200, 630], ["icon", 192, 192], ["apple-icon", 180, 180]] as const) {
      const path = `app/${file}.png`;
      expect(await sharp(path).metadata(), file).toMatchObject({ width, height, format: "png" });
      expect(statSync(path).size).toBeLessThan(300_000);
      expect(readFileSync("data/samples/MANIFEST.json", "utf8")).toContain(path);
    }
  });
});
