"use client";

/* The home page's figures from the store's orders (Dashboard.tsx). Each reads every order (tens of thousands in a big
   store), so each is worked out when what it is made of changes, never because the page is drawn again: a letter in the
   goal's box, a bar pointed at, a refresh button that spins. */

import { useMemo } from "react";
import { jordanDayStart, jordanParts } from "./jordanTime";
import type { Order, Product } from "./records";
import { latestOrders, ordersReport, previousSpan, rangeSpan, salesFigures, salesSeries, type CountedOrder, type OrdersReport, type SalesFigures, type Series } from "./storeNumbers";

export type HomeFigures = {
  /** the chart: each day of this month (daily) or each month of this year (monthly) */
  chart: Series;
  thisMonth: SalesFigures;
  /** the same days of last month (1 to 13 November beside 1 to 13 December) */
  lastMonth: SalesFigures;
  monthOrders: OrdersReport;
  lastMonthOrders: OrdersReport;
  /** the 5 newest orders */
  newest: Order[];
};

/** `today`: any moment of the day shown. Every figure counts whole Jordan days, so only the Jordan day matters (its first
    moment stands for it below): the same day keeps the figures, a new one after Jordan's midnight starts new ones. A
    changed order or product is a new list (never changed in place), so it is counted at once. */
export function useHomeFigures(orders: CountedOrder[], products: Product[], today: Date, mode: "daily" | "monthly"): HomeFigures {
  const { y, m, d } = jordanParts(today.getTime());
  const day = jordanDayStart(y, m, d);
  const chart = useMemo(() => salesSeries(orders, day, mode), [orders, day, mode]);
  const sales = useMemo(
    () => ({ thisMonth: salesFigures(orders, products, rangeSpan(2, day)), lastMonth: salesFigures(orders, products, previousSpan(2, day)) }),
    [orders, products, day],
  );
  const placed = useMemo(
    () => ({ monthOrders: ordersReport(orders, rangeSpan(2, day)), lastMonthOrders: ordersReport(orders, previousSpan(2, day)) }),
    [orders, day],
  );
  const newest = useMemo(() => latestOrders(orders, 5), [orders]);
  return { chart, ...sales, ...placed, newest };
}
