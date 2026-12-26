/** The home page: what it promises is true, and the share image and icon are in place. */
import { readFileSync, statSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, test, vi } from "vitest";
import { LangProvider } from "../components/lang";
import { SiteFooter, SiteProvider } from "../components/site";
import Home from "../app/page";
import { HOME, type Lang } from "../lib/app/strings";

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
    expect(said).toContain("never sent with a question or for the voice. You can cover it in the photo.");
    expect(HOME.privacyText[0].en).toContain("a photo goes through our server to Sarvam AI");
  });
  test("the share image and the icons have the right sizes, and are small enough for WhatsApp", async () => {
    for (const [file, width, height] of [["share", 1200, 630], ["icon", 192, 192], ["icon_apple", 180, 180]] as const) {
      const path = `data/samples/demo/${file}.png`;
      expect(await sharp(path).metadata(), file).toMatchObject({ width, height, format: "png" });
      expect(statSync(path).size).toBeLessThan(300_000);
      expect(readFileSync("data/samples/MANIFEST.json", "utf8")).toContain(path);
    }
  });
});
