import { describe, expect, it } from "vitest";
import { hasSealMark, seal, sealMarkSql } from "./crypto";
import { KeptStores, madeOnce, type KeptRow } from "./keptStores";

const row = (mark: string, letters: number): KeptRow => ({ mark, text: "x".repeat(letters) });
/* what a row is counted as */
const counted = (letters: number) => (letters + 100) * 8;
const rows = (...r: KeptRow[]) => new Map(r.map((x, i) => [`k${i}`, x]));

describe("the stores this process keeps", () => {
  it("the memory they take stays under the limit: the store seen longest ago goes first", () => {
    const s = new KeptStores(3 * counted(1000));
    for (const name of ["a", "b", "c"]) s.put(name, rows(row(name, 1000)));
    expect(s.size).toEqual({ stores: 3, bytes: 3 * counted(1000) });
    /* a is seen again, so b is the oldest */
    s.put("a", s.get("a") ?? new Map());
    s.put("d", rows(row("d", 500), row("d2", 400)));
    expect(["a", "b", "c", "d"].map((n) => !!s.get(n))).toEqual([true, false, true, true]);
    /* a store that grew counts as it is now */
    s.put("a", rows(row("a2", 2500)));
    expect(["a", "c", "d"].map((n) => !!s.get(n))).toEqual([true, false, false]);
    expect(s.size).toEqual({ stores: 1, bytes: counted(2500) });
  });

  it("a store bigger than the whole limit is not kept, and pushes nobody out; what was kept of it goes", () => {
    const s = new KeptStores(counted(1000));
    s.put("small", rows(row("1", 100)));
    s.put("big", rows(row("2", 100)));
    s.put("big", rows(row("3", 1001)));
    expect([!!s.get("small"), !!s.get("big")]).toEqual([true, false]);
    s.put("small", new Map());
    expect(s.size).toEqual({ stores: 0, bytes: 0 });
  });

  it("a thousand stores in turn never pass the limit", () => {
    const s = new KeptStores(1_000_000);
    for (let i = 0; i < 1000; i++) {
      s.put(`s${i}`, rows(row(`${i}`, (i * 37) % 900)));
      expect(s.size.bytes).toBeLessThanOrEqual(1_000_000);
    }
    expect(s.get("s999")).toBeDefined();
  });

  it("what is made of a row is made once, again when it is asked another way, and nobody can change it", () => {
    const r = row("m", 1);
    let made = 0;
    const make = (text: string | undefined, also: string) => ({ n: ++made, text, also, list: [{ a: 1 }] });
    const get = (also: string) => madeOnce(r, make, r.text, also);
    expect(get("ar")).toBe(get("ar"));
    expect([made, get("en"), made]).toEqual([1, { n: 2, text: "x", also: "en", list: [{ a: 1 }] }, 2]);
    expect(() => void (get("en").list[0].a = 2)).toThrow();
    expect(() => get("en").list.push({ a: 3 })).toThrow();
    /* another maker of the same row is not given what the first made */
    expect(madeOnce(r, (t, also: string) => `${t}${also}`, r.text, "en")).toBe("xen");
  });

  it("no row kept, or not the row of this text: made each time of the text asked for, and frozen too, so a caller that changes it fails in every test", () => {
    const make = (text: string | undefined) => ({ text });
    const r = row("m", 1);
    madeOnce(r, make, r.text, null);
    for (const x of [undefined, r]) {
      const one = madeOnce(x, make, "other", null);
      expect(one).toEqual({ text: "other" });
      expect(one).not.toBe(madeOnce(x, make, "other", null));
      expect(() => void (one.text = "")).toThrow();
    }
    expect(madeOnce(r, make, r.text, null)).toEqual({ text: "x" });
  });

  it("null is a thing made too", () => {
    const r = row("m", 1);
    let made = 0;
    const make = () => (made++, null);
    for (let i = 0; i < 2; i++) expect(madeOnce(r, make, r.text, null)).toBeNull();
    expect(made).toBe(1);
  });
});

describe("a sealed value's mark", () => {
  const markOf = (sealed: string) => `#${sealed.slice(0, 41)}`;
  it("covers the whole random start and check of the seal, so no two saves share one, even of one text", () => {
    expect(sealMarkSql("d.value")).toBe("'#' || left(d.value, 41)");
    const marks = new Set(Array.from({ length: 2000 }, () => markOf(seal("[]"))));
    expect(marks.size).toBe(2000);
    for (const m of marks) expect(hasSealMark(m)).toBe(true);
    const bytes = Buffer.from(seal("the text").slice(3), "base64");
    expect(markOf(`e1:${bytes.toString("base64")}`)).not.toBe(markOf(`e1:${Buffer.concat([bytes.subarray(0, 27), Buffer.from([bytes[27] ^ 1]), bytes.subarray(28)]).toString("base64")}`));
  });
  it("a value with no seal has none", () => {
    for (const v of ["", "#", "#[]", `#${"[".repeat(41)}`, "#e1:abc"]) expect(hasSealMark(v), v).toBe(false);
  });
});
