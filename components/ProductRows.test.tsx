/* The Products page's list: a long one drawn part by part, and never again for a letter typed in the editor beside it. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductRows, ROWS_AFTER, ROWS_AT_ONCE, rowsToDraw } from "./ProductRows";
import type { Product } from "./records";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const ids = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: from + i }));
const has = (list: { id: number }[]) => new Set(list.map((x) => x.id));

describe("how much of the list is drawn", () => {
  it("a short list at once, a long one in parts until every product is in the page", () => {
    expect(rowsToDraw(ids(1, 24), new Set())).toBe(24);
    const list = ids(1, 2000);
    let n = rowsToDraw(list, new Set());
    expect(n).toBe(ROWS_AT_ONCE);
    while (n < list.length) {
      const to = rowsToDraw(list, has(list.slice(0, n)), null, ROWS_AFTER);
      expect(to).toBe(Math.min(list.length, n + ROWS_AFTER));
      n = to;
    }
  });
  it("the rows in the page stay when the list changes: a new product first, another order, a search emptied", () => {
    const list = ids(1, 500);
    expect(rowsToDraw([{ id: 9999 }, ...list], has(list))).toBe(501);
    expect(rowsToDraw([...list].reverse(), has(list))).toBe(500);
    /* five found, then all again: those five and one part more, not 500 at once */
    const found = [list[3], list[100], list[200], list[300], list[499]];
    expect(rowsToDraw(list, has(found))).toBe(ROWS_AT_ONCE + 1);
  });
  it("down to the product just saved, wherever it is, so it can come into view", () => {
    expect(rowsToDraw(ids(1, 2000), new Set(), 1500)).toBe(1500);
    expect(rowsToDraw(ids(1, 2000), new Set(), 5)).toBe(ROWS_AT_ONCE);
    /* one the filter leaves out changes nothing */
    expect(rowsToDraw(ids(1, 2000), new Set(), 7777)).toBe(ROWS_AT_ONCE);
  });
});

const product = (id: number, more: Partial<Product> = {}) => ({ id, name: `P${id}`, categories: [], images: [], price: 5, sale: null, quantity: 3, hidden: false, featured: false, created: id, ...more }) as unknown as Product;
const draw = (list: Product[], more: object = {}) =>
  renderToStaticMarkup(<ul><ProductRows list={list} open={null} flash={null} picked={[]} selecting={false} lang="en" catNames={[]} bothLangs={false} onPress={() => {}} onPick={() => {}} {...more} /></ul>);

describe("a row", () => {
  it("says it is the open one, the one just saved, ticked, deleted, on sale", () => {
    const html = draw([product(1), product(2, { deletedAt: 9 }), product(3, { sale: 4 })], { open: 1, flash: 3, picked: [2], selecting: true });
    const rows = html.split("<li ").slice(1);
    expect(rows.map((r) => /data-row="(\d+)"/.exec(r)?.[1])).toEqual(["1", "2", "3"]);
    expect(rows[0]).toMatch(/class="pp-r on /);
    expect(rows[2]).toMatch(/class="pp-r\s+flash/);
    expect(rows[1]).toMatch(/class="pp-r\s+del /);
    expect(rows.map((r) => /<input[^>]*checked/.test(r))).toEqual([false, true, false]);
    expect(rows[2]).toContain('<s dir="ltr">5.00</s>');
  });
  it("has no checkbox until «تحديد»", () => {
    expect(draw([product(1)])).not.toContain("<input");
  });
});

/* read from the files: typing in the editor draws Products again, and the rows only stay as they are while everything
   given to them is the same object as before */
describe("typing in the editor", () => {
  it("gives the rows the same functions each time", () => {
    const page = read("components/Products.tsx");
    const given = /<ProductRows ([^>]*)\/>/.exec(page)?.[1] ?? "";
    expect(given).toContain("onPress={onPress} onPick={togglePick}");
    expect(given).not.toMatch(/=>|\[\]|\{\{|\.map|\.filter/);
    expect(page).toMatch(/const onPress = useCallback\(/);
    expect(page).toMatch(/const togglePick = useCallback\(/);
    expect(page).toMatch(/const shown = useMemo\(/);
  });
  it("the scrollbars' watcher doesn't lay out the rows out of view", () => {
    expect(read("components/Products.tsx")).toContain('<ul className="pp-rows" data-dsb-rows>');
    expect(read("components/DashScrollbars.tsx")).toMatch(/data-dsb-rows"\) \? NodeFilter\.FILTER_REJECT/);
    expect(read("components/products.css")).toMatch(/\.pp-r \{ --pp-more: 0px; content-visibility: auto; contain-intrinsic-height: auto /);
  });
});
