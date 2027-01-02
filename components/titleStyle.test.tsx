import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import tailwind from "../tailwind.config";
import { Stretch, TitleWords } from "./Stretch";

/* Owner, 1 Jan 2027: everything of Bastah's is in Thmanyah Sans, its purple title words too. The other fonts are only for
   merchants' stores (components/storefront, the store designer) and are made in app/layout.tsx */
const files = ["app", "components"].flatMap((dir) =>
  readdirSync(path.join(process.cwd(), dir), { recursive: true, encoding: "utf8" })
    .map((f) => `${dir}/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\.|^components\/(storefront|designer)\/|^app\/layout\.tsx$/.test(f)),
);

describe("Bastah's own pages", () => {
  it("name no font but Thmanyah", () => {
    const other = /var\(--font-(?!sans\b|mono)|font-?family:[^;{}]*"?(Readex Pro|El Messiri|Aref Ruqaa|Amiri)|\bfont-serif\b/i;
    const wrong = files.flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .flatMap((line, i) => (other.test(line) ? [`${f}:${i + 1}`] : [])),
    );
    expect(wrong).toEqual([]);
  });
  /* `font-sans` was Tailwind's own, the computer's font: part of the sign-up page was drawn in it */
  it("have it behind every font class", () => {
    const fonts = (tailwind.theme?.extend as { fontFamily: Record<string, string[]> }).fontFamily;
    expect(Object.fromEntries(["sans", "display", "body"].map((k) => [k, fonts[k]?.[0]]))).toEqual({ sans: "var(--font-sans)", display: "var(--font-sans)", body: "var(--font-sans)" });
  });
});

const words = (html: string) => html.replace(/<[^>]+>/g, "");
describe("a stretched word", () => {
  it("is drawn beside its real letters, which stay the page's text", () => {
    const html = renderToStaticMarkup(<Stretch>مهما كانت بضاعتك، لها مكان</Stretch>);
    expect(html).toContain('data-w="بضـــاعتك"');
    expect(words(html)).toBe("مهما كانت بضاعتك، لها مكان");
  });
  it("is the coloured one first, and two in a page's title at most", () => {
    const html = renderToStaticMarkup(<TitleWords before="بضاعتك ومتجرك " accent="بوضوح" />);
    expect(html.match(/data-w="[^"]+"/g)).toEqual(['data-w="ومتجـــرك"', 'data-w="بوضـــوح"']);
    expect(words(html)).toBe("بضاعتك ومتجرك بوضوح");
  });
  it("is never part of a word that isn't listed, nor English", () => {
    expect(renderToStaticMarkup(<Stretch>متجركم وبضاعتكم</Stretch>)).toBe("متجركم وبضاعتكم");
    expect(renderToStaticMarkup(<TitleWords before="Your store, " accent="clearly" />)).not.toContain("kash");
  });
});
