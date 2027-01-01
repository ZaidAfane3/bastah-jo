/* The home page's figures (homeFigures.ts) are kept between draws, so this holds what keeping them must never cost: a
   changed order, product, day or view is counted at once, and what is kept is what the shared functions
   (storeNumbers.ts) answer at that very moment. Drawn with React itself: a component that draws itself again with the next
   props of the list. */
import { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useHomeFigures, type HomeFigures } from "./homeFigures";
import type { Product } from "./records";
import { latestOrders, ordersReport, previousSpan, rangeSpan, salesFigures, salesSeries, type CountedOrder } from "./storeNumbers";

type Props = { orders: CountedOrder[]; products: Product[]; today: Date; mode: "daily" | "monthly" };
function draws(steps: Props[]): HomeFigures[] {
  const out: HomeFigures[] = [];
  function Page() {
    const [i, next] = useState(0);
    const p = steps[i];
    out.push(useHomeFigures(p.orders, p.products, p.today, p.mode));
    if (i < steps.length - 1) next(i + 1);
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  expect(out).toHaveLength(steps.length);
  return out;
}
/* as the page worked them out on every draw, from the moment itself */
const fresh = ({ orders, products, today, mode }: Props): HomeFigures => ({
  chart: salesSeries(orders, today, mode),
  thisMonth: salesFigures(orders, products, rangeSpan(2, today)),
  lastMonth: salesFigures(orders, products, previousSpan(2, today)),
  monthOrders: ordersReport(orders, rangeSpan(2, today)),
  lastMonthOrders: ordersReport(orders, previousSpan(2, today)),
  newest: latestOrders(orders, 5),
});

const at = (s: string) => new Date(`${s}+03:00`);
const order = (id: number, created: string, more: object = {}): CountedOrder =>
  ({ id, customer: `C${id}`, phone: "0790000000", channel: 1, pay: "cash", payment: "paid", status: "delivered", total: 10 + id, items: [{ id: 1, name: "Oud", qty: 1, price: 10 + id }], created: at(created).getTime(), ...more }) as unknown as CountedOrder;
const PRODUCTS = [{ id: 1, name: "Oud", price: 40, sale: null, cost: 12, quantity: 10 }] as unknown as Product[];
/* one of them is behind its history (changed a moment ago: storeNumbers.ts dates that change "now") */
const ORDERS = [
  order(1, "2026-11-30T23:59:00"),
  order(2, "2026-12-01T00:01:00"),
  order(3, "2026-12-14T12:00:00", { pay: "card", payment: "test" }),
  order(4, "2026-12-15T01:00:00", { facts: { moves: [], steps: [{ at: at("2026-12-15T01:00:00").getTime(), status: "pending", payment: "test" }] } }),
  order(5, "2026-11-10T12:00:00"),
  order(6, "2026-10-10T12:00:00"),
];
const NOON: Props = { orders: ORDERS, products: PRODUCTS, today: at("2026-12-15T12:00:00"), mode: "monthly" };

afterEach(() => vi.useRealTimers());

describe("the home page's figures", () => {
  it("drawn again with nothing changed: the same figures, not worked out again", () => {
    const [a, b, c] = draws([NOON, NOON, { ...NOON, today: at("2026-12-15T12:01:00") }]);
    for (const k of Object.keys(a) as (keyof HomeFigures)[]) {
      expect(b[k]).toBe(a[k]);
      /* the next read's minute, the same day */
      expect(c[k]).toBe(a[k]);
    }
  });

  it("a new order, a changed one, a deleted one, the products or the view: counted on that very draw", () => {
    const more = [...ORDERS, order(7, "2026-12-15T11:59:00")];
    const refunded = more.map((o) => (o.id === 2 ? ({ ...o, status: "cancelled" } as CountedOrder) : o));
    const steps: Props[] = [NOON, { ...NOON, orders: more }, { ...NOON, orders: refunded }, { ...NOON, orders: more.slice(1) }, { ...NOON, products: [] }, { ...NOON, mode: "daily" }, NOON];
    const got = draws(steps);
    got.forEach((g, i) => expect(g).toEqual(fresh(steps[i])));
    expect(got.slice(0, 4).map((g) => g.monthOrders.all)).toEqual([2, 3, 3, 3]);
    expect(got[1].newest[0].id).toBe(7);
    expect(got[2].thisMonth.net).toBeLessThan(got[1].thisMonth.net);
  });

  it("Jordan's midnight, a new month and a new year: the new day's figures", () => {
    /* 23:59 and 00:01 in Jordan are 20:59 and 21:01 the evening before in UTC: the browser's own day is not what counts */
    const moments = ["2026-12-15T23:59:59", "2026-12-16T00:00:00", "2026-12-31T23:59:59", "2027-01-01T00:00:00", "2027-01-01T00:01:00"];
    const steps = moments.map((m) => ({ ...NOON, today: at(m) }));
    const got = draws(steps);
    got.forEach((g, i) => expect(g).toEqual(fresh(steps[i])));
    expect(got[1].thisMonth).not.toBe(got[0].thisMonth);
    expect(got[3].monthOrders.all).toBe(0);
    /* 1 January beside 1 December */
    expect(got[3].lastMonthOrders.all).toBe(1);
    expect(got[4].thisMonth).toBe(got[3].thisMonth);
  });

  it("any moment of a day gives that day's figures, with an order whose history is behind it", () => {
    vi.useFakeTimers();
    const day = ["00:00:00", "01:30:00", "12:00:00", "23:59:59"].map((h) => {
      const today = at(`2026-12-15T${h}`);
      vi.setSystemTime(today);
      return fresh({ ...NOON, today });
    });
    for (const f of day) expect(f).toEqual(day[0]);
    expect(day[0].thisMonth.orders).toBeGreaterThan(0);
  });
});
