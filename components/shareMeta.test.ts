/* What a shared link to Bastah shows: the Arabic card, the English one on an English page, or the page's own picture. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shareMeta } from "./shareMeta";

const page = { title: "t", description: "d", url: "/" };
/** The picture's address in both kinds of tags */
const shown = (o: Parameters<typeof shareMeta>[0]) => {
  const { openGraph, twitter } = shareMeta(o);
  return [openGraph?.images, twitter?.images].map((x) => (x as { url: string }[]).map((i) => i.url));
};

describe("the picture of a shared link", () => {
  it("an Arabic page: the Arabic card", () => {
    expect(shown(page)).toEqual([["/opengraph-image.png"], ["/opengraph-image.png"]]);
    expect(shown({ ...page, locale: "ar_JO" })).toEqual([["/opengraph-image.png"], ["/opengraph-image.png"]]);
  });
  it("an English page: the English card", () => {
    expect(shown({ ...page, locale: "en_US" })).toEqual([["/opengraph-image-en.png"], ["/opengraph-image-en.png"]]);
  });
  it.each(["ar_JO", "en_US"] as const)("a page with its own picture keeps it (%s)", (locale) => {
    const image = { url: "/sara-shop/og.png", width: 1200, height: 630, alt: "Sara" };
    expect(shown({ ...page, locale, image })).toEqual([[image.url], [image.url]]);
  });
  it.each(["opengraph-image.png", "opengraph-image-en.png"])("public/%s is there, 1200 x 630 and under 400 KB", (file) => {
    const png = readFileSync(`public/${file}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(400 * 1000);
  });
});
