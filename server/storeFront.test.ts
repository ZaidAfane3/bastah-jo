/* The little shop front of Diwan's list of stores: the colour, the cover's picture and three products' pictures, only by
   addresses any visitor can open. */
import { describe, expect, it } from "vitest";
import { storeFrontOf } from "./storeFront";

const pic = (c: string) => `/media/${c.repeat(24)}`;
const hero = (settings: object, more: object = {}) => ({ sections: [{ type: "text", settings: { photo: pic("z") } }, { type: "hero", settings, ...more }] });

describe("storeFrontOf", () => {
  it("nothing saved: nothing to draw, only the colour of the setup", () => {
    expect(storeFrontOf(null, null, "")).toEqual({ color: "", cover: "", items: [] });
    expect(storeFrontOf({}, [], "#3E8E63")).toEqual({ color: "#3e8e63", cover: "", items: [] });
  });
  it("the design's colour comes first, and only a real one", () => {
    expect(storeFrontOf({ theme: { primary: "#112233" } }, [], "#3e8e63").color).toBe("#112233");
    expect(storeFrontOf({ theme: { primary: "red;background:url(x)" } }, [], "#3e8e63").color).toBe("#3e8e63");
  });
  it("the cover's first picture; a video, a colour or a hidden cover is none", () => {
    expect(storeFrontOf(hero({ backgrounds: [{ kind: "color", color: "#fff" }, { kind: "image", image: pic("a") }] }), [], "").cover).toBe(pic("a"));
    expect(storeFrontOf(hero({ photo: pic("b") }), [], "").cover).toBe(pic("b"));
    expect(storeFrontOf(hero({ backgrounds: [{ kind: "video", image: pic("a") }] }), [], "").cover).toBe("");
    expect(storeFrontOf(hero({ photo: pic("b") }, { visible: false }), [], "").cover).toBe("");
  });
  it("the first three products with a picture, never a hidden one or one in the bin", () => {
    const products = [
      { id: 1, images: [] },
      { id: 2, images: [pic("h")], hidden: true },
      { id: 3, images: [pic("d")], deletedAt: Date.now() },
      { id: 4, images: [pic("a"), pic("x")] },
      { id: 5, images: [], colours: [{ images: [pic("b")] }] },
      { id: 6, images: [pic("c")] },
      { id: 7, images: [pic("e")] },
    ];
    expect(storeFrontOf(null, products, "").items).toEqual([pic("a"), pic("b"), pic("c")]);
  });
  it("only Bastah's own addresses", () => {
    for (const bad of ["data:image/png;base64,AAAA", "https://other.site/a.jpg", "//other.site/a.jpg", "/media/short", "/a/../b.jpg", 'x" onerror="', "javascript:alert(1)", 5]) expect(storeFrontOf(hero({ photo: bad }), [{ images: [bad] }], ""), String(bad)).toMatchObject({ cover: "", items: [] });
    expect(storeFrontOf(null, [{ images: ["/demo/haqiba/p-wine.jpg"] }], "").items).toEqual(["/demo/haqiba/p-wine.jpg"]);
  });
});
