/* The quick answers for text that needs no cleaning (components/safe.ts LINE_WORK, LINES_WORK) and for the language of a
   product's words (components/productWords.ts sureLang) change no answer. The full rules are written out again here, as
   they were before there was a quick answer, and both are asked about every UTF-16 unit, every short text made of the
   characters that matter, and many made-up ones (the same ones each run). These cleaners guard what visitors and
   merchants type: one text that comes out different is a hole. */
import { describe, expect, it } from "vitest";
import { otherLang } from "./productWords";
import { cleanLine, cleanLines, cleanParagraph, cleanText, cutText } from "./safe";
import { textLang } from "./storeEnglish";
import { lazySearchIndex, searchIndex, searchProducts } from "./storefront/search";
import type { StoreProduct } from "./storefront/useStoreData";

/* ---- the full rules ---- */
const NO_WIDTH = /[\u00ad\u180e\u200b\u2060\ufeff]/g;
const EDGE_BLANKS = /^[\s\u200c\u200d]+|[\s\u200c\u200d]+$/g;
const fullLine = (s: string, max = 200) =>
  cutText(cleanText(s.replace(NO_WIDTH, "").replace(/\s+/g, " "), max * 2).replace(EDGE_BLANKS, ""), max).replace(EDGE_BLANKS, "");
const fullLines = (s: string, max = 2000) => {
  const kept = cleanParagraph(s.replace(NO_WIDTH, ""), max * 2)
    .split("\n")
    .map((l) => l.replace(/[^\S\n]+/g, " ").replace(EDGE_BLANKS, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cutText(kept, max).trim();
};
const fullLang = (s: string) => {
  const letters = s.match(/\p{L}/gu) ?? [];
  const ar = letters.filter((c) => textLang(c) === "ar").length;
  if (ar) return textLang(letters[0] ?? "") === "ar" || ar * 2 >= letters.length ? "ar" : null;
  return letters.length ? "en" : null;
};

/* the texts whose answer differs, as code units, so a failure can be read */
const units = (s: string) => Array.from({ length: Math.min(s.length, 20) }, (_, i) => s.charCodeAt(i).toString(16)).join(" ");
const wrong: string[] = [];
const same = (s: string, max?: number) => {
  if (cleanLine(s, max) !== fullLine(s, max)) wrong.push(`cleanLine ${max}: ${units(s)}`);
  if (cleanLines(s, max) !== fullLines(s, max)) wrong.push(`cleanLines ${max}: ${units(s)}`);
};
const noneWrong = () => expect(wrong.splice(0).slice(0, 10)).toEqual([]);

/* the same made-up numbers each run (mulberry32) */
const numbers = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const textOf = (from: readonly string[], n: number, next: () => number) => Array.from({ length: n }, () => from[Math.floor(next() * from.length)]).join("");

const MARKS = [
  " ", "a", "b", "ب", "é", ".", "\n", "\r", "\t", "\v", "\f", "<", ">", "\u0000", "\u0007", "\u001f", "\u007f", "\u0085", "\u00a0", "\u00ad", "\u1680", "\u180e",
  "\u2003", "\u200b", "\u200c", "\u200d", "\u200e", "\u200f", "\u2028", "\u2029", "\u202a", "\u202e", "\u202f", "\u205f", "\u2060", "\u2066", "\u2069", "\u206a", "\u3000", "\ufeff", "😀", "\ud83d", "\ude00", "&lt;",
] as const;

describe("a text that needs no cleaning comes back as it is, and every other is cleaned as before", () => {
  it("every UTF-16 unit: alone, inside, at an edge, twice, beside a blank and beside a line break", () => {
    for (let c = 0; c < 0x10000; c++) {
      const x = String.fromCharCode(c);
      for (const s of [x, `a${x}b`, `${x}a ${x}`, `a${x}${x}b`, `a ${x} b\n${x}c${x}\nd`]) same(s);
    }
    noneWrong();
  }, 60_000);

  it("half an emoji beside any other half, and whole ones", () => {
    const halves = ["\ud800", "\ud83d", "\udbff", "\udc00", "\ude00", "\udfff"];
    for (const a of halves) for (const b of halves) for (const s of [a + b, `x${a}${b}y`, `${a}\u200b${b}`, `${a}<${b}`, `${a} ${b}`, a + b + a, b + a + b]) for (const max of [1, 2, 3, 4, 200]) same(s, max);
    noneWrong();
    expect(cleanLine("ورد 🌸 👨‍👩‍👧 🇯🇴")).toBe("ورد 🌸 👨‍👩‍👧 🇯🇴");
  });

  it("every text of up to five of the characters whose order matters, cut at any length", () => {
    const from = ["a", " ", "\n", "\r", "\u200c", "\u200b", "<", "\u00a0"];
    let row = [""];
    for (let n = 0; n <= 5; n++) {
      for (const s of row) {
        same(s);
        if (n < 5) for (const max of [0, 1, 2, 3, 4]) same(s, max);
      }
      row = n < 5 ? row.flatMap((s) => from.map((x) => s + x)) : [];
    }
    noneWrong();
  }, 60_000);

  it("made-up texts, short and long", () => {
    const next = numbers(20261230);
    const plain = ["a", "b", "ب", "ت", "é", ".", " ", " ", "\n", "😀", "\u200c"];
    for (let i = 0; i < 50_000; i++) same(textOf(i % 2 ? MARKS : plain, 1 + Math.floor(next() * 12), next), i % 3 ? undefined : Math.floor(next() * 12));
    /* long ones, clean but for one character somewhere */
    for (let i = 0; i < 150; i++) {
      const s = "كلمة word 😀 ".repeat(1 + Math.floor(next() * 300)).trim();
      const at = Math.floor(next() * s.length);
      same(s);
      same(s, 6000);
      same(s.slice(0, at) + MARKS[i % MARKS.length] + s.slice(at), 6000);
    }
    noneWrong();
  }, 60_000);

  it("odd limits, and anything that is not text", () => {
    for (const s of ["", "abc", "a  b", "😀😀", "a\n\n\nb"]) for (const max of [-1, 0, 1, 1.5, 3, NaN, Infinity]) same(s, max);
    noneWrong();
    for (const v of [undefined, null, 0, NaN, true, {}, [], ["a"], new String("a"), { length: 1 }, () => "a", Symbol("a"), BigInt(1)]) {
      expect(cleanLine(v)).toBe("");
      expect(cleanLines(v)).toBe("");
    }
  });

  it("nothing left of what can break a page, however it is typed", () => {
    const next = numbers(7);
    // eslint-disable-next-line no-control-regex
    const bad = /[\u0000-\u0009\u000b-\u001f\u007f<>\u00ad\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]|[\ud800-\udfff]/u;
    for (let i = 0; i < 20_000; i++) {
      const s = textOf(MARKS, 1 + Math.floor(next() * 10), next);
      if (bad.test(cleanLine(s)) || cleanLine(s).includes("\n") || bad.test(cleanLines(s))) wrong.push(units(s));
    }
    noneWrong();
  }, 60_000);

  it("a huge text takes no longer than its length", () => {
    /* what a pattern that tries again from each place would be slow on: runs of nearly the same thing. A million
       characters in a pattern that goes back would take minutes; this takes about a second. */
    const t = performance.now();
    for (const x of ["a", "ب", " a", "a ", "\u200ca", "a\n", "\n\na", "😀"]) {
      const s = `a${x.repeat(1_000_000 / x.length)}a`;
      expect(cleanLine(s, 2_000_000).length).toBeGreaterThan(0);
      expect(cleanLines(s, 2_000_000).length).toBeGreaterThan(0);
    }
    expect(performance.now() - t).toBeLessThan(30_000);
  }, 60_000);
});

describe("the language of a product's words", () => {
  /* otherLang gives the language the words are not in; where they can't be told it follows the extra words, so with
     only Arabic ones, then only English ones, all three answers show */
  const lang = (s: string) => {
    const [ar, en] = [otherLang({ name: s, nameAr: "ب" }, "name"), otherLang({ name: s, nameEn: "b" }, "name")];
    return ar !== en ? null : ar === "ar" ? "en" : "ar";
  };
  const check = (s: string) => {
    if (lang(s) !== fullLang(s.trim())) wrong.push(units(s));
  };

  it("is the one every letter counted gives: every UTF-16 unit, and made-up texts", () => {
    for (let c = 0; c < 0x10000; c++) for (const s of [String.fromCharCode(c), `a${String.fromCharCode(c)}`, `ab${String.fromCharCode(c)}`, `${String.fromCharCode(c)}ab`]) check(s);
    const next = numbers(3);
    const from = ["a", "Z", "é", "ب", "ة", "ﻻ", "ٱ", "ً", "١", "۵", "،", "ـ", "ࢠ", "ݐ", "5", " ", "-", "😀", "𝐀", "漢", "ʼ", "\ud83d"];
    for (let i = 0; i < 60_000; i++) check(textOf(from, Math.floor(next() * 9), next));
    noneWrong();
  }, 60_000);
});

describe("the store's search index", () => {
  const goods = [{ id: 1, name: "Red bag", category: "Bags" }, { id: 2, name: "حذاء", category: "أحذية", description: "red" }] as unknown as StoreProduct[];
  it("is made for the first search, once, and finds the same", () => {
    let read = 0;
    const watched = goods.map((p) => new Proxy(p, { get: (t, k) => (read++, Reflect.get(t, k)) }));
    const index = lazySearchIndex(watched);
    expect(read).toBe(0);
    expect(searchProducts(index(), "red").map((p) => p.id)).toEqual(searchProducts(searchIndex(goods), "red").map((p) => p.id));
    expect(index()).toBe(index());
  });
});
