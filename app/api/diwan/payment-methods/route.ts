import type { NextRequest } from "next/server";
import { PAY_METHODS, type PayMethod } from "@/components/diwan/platformSettings";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { staffRoute } from "@/server/staff";
import { roundFils } from "@/components/moneyText";
import { REAL_STORE_ORDER, PART_BACK_SQL } from "@/server/orderSql";

export const dynamic = "force-dynamic";

/* How much each way to pay was used, for the Payment methods card in Diwan's settings:
   - store checkouts: the orders customers placed on the stores' public pages (store_orders, where every checkout is
     saved with its way to pay, its status, its total and when it was placed). Cancelled and refunded orders are left out.
   - buying themes: the payments themes were bought with (theme_purchases payment_id). One taken before themes were paid
     for has none, and is not counted: nothing was charged for it.
   ?days=30|90|365 limits it to that many days back; anything else means all time.
   A store checkout paid by card or CliQ counts once the merchant marked its payment received (payment_status 'paid',
   server/orderSql.ts REAL_STORE_ORDER, the same rule as his own numbers); until then it is a test order: nothing was
   charged, so it is left out of `orders` / `ordersTotal` and only counted in `testOrders`. Cash is paid to the
   courier, so its total is real. */

type Use = { orders: number; ordersTotal: number; testOrders: number; stores: number; themes: number; themesTotal: number; buyers: number };
const ORDER_PAY: Record<string, PayMethod> = { cash: "cod", cliq: "cliq", card: "card" };

export const GET = staffRoute("settings", async (req: NextRequest) => {
  const days = Number(req.nextUrl.searchParams.get("days"));
  const since = [30, 90, 365].includes(days) ? Date.now() - days * 86_400_000 : 0;
  const use = Object.fromEntries(PAY_METHODS.map((m) => [m, { orders: 0, ordersTotal: 0, testOrders: 0, stores: 0, themes: 0, themesTotal: 0, buyers: 0 }])) as Record<PayMethod, Use>;
  const pool = await db();

  const orders = await pool.query(
    `SELECT o.payment_method AS method, count(*) FILTER (WHERE ${REAL_STORE_ORDER()})::int AS n,
            count(*) FILTER (WHERE NOT ${REAL_STORE_ORDER()})::int AS test,
            COALESCE(sum(o.total - ${PART_BACK_SQL()}) FILTER (WHERE ${REAL_STORE_ORDER()}), 0)::float AS total,
            count(DISTINCT o.account_id) FILTER (WHERE ${REAL_STORE_ORDER()})::int AS stores
       FROM store_orders o WHERE o.status NOT IN ('cancelled', 'refunded') AND o.created_at >= to_timestamp($1 / 1000.0) GROUP BY o.payment_method`,
    [since],
  );
  for (const r of orders.rows) {
    const m = ORDER_PAY[r.method as string];
    if (!m || !use[m]) continue;
    use[m].orders = r.n;
    use[m].testOrders = r.test;
    use[m].ordersTotal = roundFils(r.total);
    use[m].stores = r.stores;
  }

  const themes = await pool.query(
    `SELECT pay.method, count(*)::int AS n, COALESCE(sum(pay.amount), 0)::float AS total, count(DISTINCT pay.account_id)::int AS buyers
       FROM theme_purchases tp JOIN payments pay ON pay.id = tp.payment_id WHERE tp.paid_at >= to_timestamp($1 / 1000.0) GROUP BY pay.method`,
    [since],
  );
  for (const r of themes.rows) {
    const m = r.method as PayMethod;
    if (!use[m]) continue;
    use[m].themes = r.n;
    use[m].themesTotal = roundFils(r.total);
    use[m].buyers = r.buyers;
  }
  return answer({ result: "ok", use });
});
