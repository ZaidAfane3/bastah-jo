import { answer } from "@/server/auth";
import { open } from "@/server/crypto";
import { db } from "@/server/db";
import { platformSales, storeCounts, waitingCounts } from "@/server/diwanOverview";
import { prepareShops, STATUS_SQL } from "@/server/shops";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* Diwan's first page (the redesign mock-up's dhome). All live, counts and totals only (Diwan never looks at
   a merchant's products, orders or customers):
   - the three "waiting" tiles: courier proofs to review, open tickets and new store reports, the plan and theme transfers waiting for a check, and (for the figures kept from before) bug reports and ideas and documents;
   - the main numbers (stores, new this week, active, published: opened to customers at least once);
   - sales across all stores in the period (7 or 30 days: one bar a day; all: the last 12 months, one bar a month), the
     total over the same days or months as the bars. Each sale is on the day it became one and each refund on the day it
     was given, as in the merchant's own figures (server/orderSql.ts SALE_MOVES_SQL), so a past day never changes;
   - the newest stores with their theme and setup steps, the three latest tickets, and the latest internal store note.
   period: 7 (default), 30 or all; it picks the sales and the new stores (the funnel card asks /api/diwan/funnel). */
export const GET = staffRoute("shops.read", async (req) => {
  await prepareShops();
  const raw = req.nextUrl.searchParams.get("period");
  const days = raw === "all" ? null : raw === "30" ? 30 : 7;
  const pool = await db();
  const [k, waiting, newest, sales, tickets, note] = await Promise.all([
    storeCounts(pool),
    waitingCounts(pool),
    pool.query(
      `SELECT s.account_id AS id, s.name, s.slug, s.theme_id, ct.name AS theme_name, s.created_at, s.setup_done, (${STATUS_SQL}) AS status
         FROM shops s LEFT JOIN catalog_themes ct ON ct.id = s.theme_id
        WHERE $1::int IS NULL OR s.created_at > now() - make_interval(days => $1::int)
        ORDER BY s.created_at DESC LIMIT 4`,
      [days],
    ),
    platformSales(pool, days),
    pool.query(`
      SELECT t.number, t.subject, t.status, t.updated_at, s.name AS store
        FROM tickets t LEFT JOIN shops s ON s.account_id = t.account_id
       WHERE t.kind = 'support' ORDER BY t.created_at DESC LIMIT 3`),
    pool.query(`
      SELECT n.body, n.created_at, st.name AS author, s.name AS store, s.account_id AS shop
        FROM shop_notes n LEFT JOIN staff st ON st.id = n.staff_id LEFT JOIN shops s ON s.account_id = n.account_id
       ORDER BY n.created_at DESC LIMIT 1`),
  ]);
  const n = note.rows[0];
  return answer({
    result: "ok",
    period: days ? String(days) : "all",
    total: k.total,
    newWeek: k.new_week,
    active: k.active,
    /* quiet: not suspended, and no visit from the owner for 14 days or more */
    inactive: k.total - k.suspended - k.active,
    suspended: k.suspended,
    published: k.published,
    waiting,
    newest: newest.rows,
    sales,
    tickets: tickets.rows,
    note: n ? { body: open(n.body) ?? "", created_at: n.created_at, author: n.author, store: n.store, shop: String(n.shop) } : null,
  });
});
