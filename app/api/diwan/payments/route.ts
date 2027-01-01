import type { NextRequest } from "next/server";
import { answer, readJson, tooManyFor } from "@/server/auth";
import { EXPORT_MAX } from "@/components/diwan/exportCut";
import { lookupKeys } from "@/server/crypto";
import { db } from "@/server/db";
import { dayOf } from "@/server/shopActions";
import { foldLike, foldSql } from "@/server/foldSql";
import { readStoreNumber } from "@/server/storeNumber";
import { readPaymentNumber } from "@/components/paidToBastah";
import { audit, staffRoute, type Staff } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { readSettings } from "@/server/settings";
import { jordanDate } from "@/server/jordanSql";

export const dynamic = "force-dynamic";

const PAGE = 50;
const METHODS = ["cash", "cliq", "card"] as const;
/* what older rows can hold besides those (a way to pay no longer offered, or a theme bought before the way to pay was
   recorded): one "other" card and filter once some row has it, so the cards always add up to the total beside them */
const OTHER_SQL = `COALESCE(x.method, '') NOT IN ('cash', 'cliq', 'card')`;
const KINDS = ["payment", "theme"];
/* the rows that are money received: every payment (a theme's too), and not a theme taken before themes were paid for */
const MONEY = "x.charged";

/* Every payment to Bastah in one list: the payments staff recorded (a transfer confirmed) and the
   themes merchants bought in the theme store. A theme paid for is one row, its payment, of kind "theme"; one that bought photo credits is a payment with `credits`, the photos of its pack. A theme taken
   before themes were paid for has no payment: it is listed with the price it had, `charged` false, and is not money
   received, so the total and the summary by method leave it out. A free theme is not listed. A purchase's day is its day in Jordan, so it sorts and
   filters with the marked payments' paid-on days. Newest first.
   Filters: kind (payment or theme), shop (one store's account id), method, from/to (paid on, yyyy-mm-dd), q (store name, owner email or mobile, the
   payment's reference or its number, components/paidToBastah.ts, the theme, or the store number the merchant wrote in his transfer note, server/storeNumber.ts). Gives the total of what matches, and how each method was used (payments, JOD and
   stores) over the same kind, dates and search but every method, so the summary shows the whole picture while the list
   is narrowed. The page's list has no owner's email (security F08: it could be paged through for every merchant's); the
   same list for a CSV file (up to EXPORT_MAX rows, `count` says how many match, with every owner's email) is the POST below, behind the password. */
async function payments(req: NextRequest, staff: Staff, exporting: boolean) {
  const p = req.nextUrl.searchParams;
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (v: unknown) => `$${params.push(v)}`;
  /* one store only (its page's "See all") */
  const shop = p.get("shop") ?? "";
  if (/^\d{1,18}$/.test(shop)) where.push(`x.account_id = ${add(shop)}`);
  const from = dayOf(p.get("from"));
  if (from) where.push(`x.paid_on >= ${add(from)}::date`);
  const to = dayOf(p.get("to"));
  if (to) where.push(`x.paid_on <= ${add(to)}::date`);
  const q = (p.get("q") ?? "").trim().slice(0, 100);
  if (q) {
    const like = add(foldLike(q));
    const [e, m] = lookupKeys(q);
    /* the owner's email and mobile are encrypted: found only when typed in full. A theme is found by its code name or
       the name the theme store gives it. */
    /* the store number, when what was typed is one (5 digits, «#48213» too) */
    const no = readStoreNumber(q);
    /* the payment number the merchant reads on his receipt («P-000017») */
    const pay = readPaymentNumber(q);
    where.push(`(${["s.name", "s.slug", "x.reference", "x.theme_id", "x.theme_name->>'en'", "x.theme_name->>'ar'"].map((c) => `${foldSql(c)} LIKE ${like}`).join(" OR ")} OR a.email_hash = ${add(e)} OR a.phone_hash = ${add(m)}${
                   no === null ? "" : ` OR s.store_number = ${add(no)}`
                 }${pay === null ? "" : ` OR (x.charged AND x.id = ${add(pay)}::bigint)`})`);
  }
  /* both kinds as one set of rows with the same columns; a theme with no payment has no reference, note or staff member */
  const joins = `FROM (
        SELECT CASE WHEN tp.id IS NULL THEN 'payment' ELSE 'theme' END AS kind, true AS charged, pay.id, pay.account_id, pay.amount, pay.method,
               pay.reference, pay.paid_on, pay.note, st.name AS marked_by, pay.created_at, tp.theme_id, ct.name AS theme_name, pc.credits
          FROM payments pay LEFT JOIN staff st ON st.id = pay.marked_by
               LEFT JOIN theme_purchases tp ON tp.payment_id = pay.id LEFT JOIN catalog_themes ct ON ct.id = tp.theme_id
               LEFT JOIN photo_credit_requests pc ON pc.payment_id = pay.id
        UNION ALL
        SELECT 'theme', false, tp.id, tp.account_id, tp.price, tp.method, '', ${jordanDate("tp.paid_at")}, '',
               NULL, tp.paid_at, tp.theme_id, ct.name, NULL
          FROM theme_purchases tp LEFT JOIN catalog_themes ct ON ct.id = tp.theme_id
         WHERE tp.price > 0 AND tp.payment_id IS NULL
      ) x JOIN accounts a ON a.id = x.account_id LEFT JOIN shops s ON s.account_id = x.account_id`;
  /* how many of each kind match the rest of the filters, for the page's tabs (before the kind is chosen) */
  const kindSql = `SELECT x.kind, count(*)::int AS n ${joins} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} GROUP BY x.kind`;
  const kindParams = [...params];
  const kind = p.get("kind");
  if (kind && KINDS.includes(kind)) where.push(`x.kind = ${add(kind)}`);
  /* the summary by method (and, as the ROLLUP row, every method together: GROUPING tells it apart from purchases made
     before the way to pay was recorded, whose method is empty too): before the method filter is added, with the
     parameters as they are now */
  const methodWhere = [...where, MONEY];
  const methodSql = `SELECT x.method, GROUPING(x.method) = 1 AS every, count(*)::int AS n, COALESCE(sum(x.amount), 0)::numeric(14, 3) AS total,
                            count(DISTINCT x.account_id)::int AS stores, count(DISTINCT x.account_id) FILTER (WHERE ${OTHER_SQL})::int AS other_stores
                       ${joins} WHERE ${methodWhere.join(" AND ")} GROUP BY ROLLUP (x.method)`;
  const methodParams = [...params];
  const method = p.get("method");
  if (method === "other") where.push(OTHER_SQL);
  else if (method && (METHODS as readonly string[]).includes(method)) where.push(`x.method = ${add(method)}`);
  const fromSql = `${joins} ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(p.get("page") ?? "1", 10) || 1));
  const pool = await db();
  const [rows, sum, byMethod, byKind, shopRow] = await Promise.all([
    pool.query(
      `SELECT x.kind, x.charged, x.id, x.account_id AS shop_id, s.name AS shop, s.store_number, a.name AS owner, ${exporting ? "a.email, " : ""}x.amount, x.method, x.reference,
              x.paid_on::text AS paid_on, x.note, x.marked_by, x.theme_id, x.theme_name, x.credits, x.created_at
         ${fromSql} ORDER BY x.paid_on DESC, x.created_at DESC, x.kind, x.charged, x.id DESC
         LIMIT ${exporting ? EXPORT_MAX : PAGE} OFFSET ${exporting ? 0 : (page - 1) * PAGE}`,
      params,
    ),
    /* n: every row (for the pages); paid and total: only what is money received */
    pool.query(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE ${MONEY})::int AS paid,
              COALESCE(sum(x.amount) FILTER (WHERE ${MONEY}), 0)::numeric(14, 3) AS total ${fromSql}`,
      params,
    ),
    exporting ? null : pool.query(methodSql, methodParams),
    exporting ? null : pool.query(kindSql, kindParams),
    /* the store's name, for the note above a list narrowed to it */
    /^\d{1,18}$/.test(shop) && !exporting
      ? pool.query(`SELECT COALESCE(NULLIF(s.name, ''), a.name) AS name, s.store_number FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = $1`, [shop])
      : null,
  ]);
  if (exporting) await audit(req, staff.id, "payments.export", undefined, null, { rows: rows.rows.length, filters: Object.fromEntries(p) });
  const n = sum.rows[0].n;
  /* every method, in a fixed order, even one nobody has used yet */
  const { payment_methods: ways } = await readSettings(["payment_methods"] as const);
  const methods: { method: string; on: boolean; count: number; total: string; stores: number }[] = METHODS.map((m) => {
    const r = byMethod?.rows.find((x) => !x.every && x.method === m);
    /* on: whether it is on in the platform settings now (the page greys one that is off) */
    return { method: m, on: ways[m === "cash" ? "cod" : m].on, count: r?.n ?? 0, total: r?.total ?? "0.000", stores: r?.stores ?? 0 };
  });
  const others = (byMethod?.rows ?? []).filter((x) => !x.every && !(METHODS as readonly string[]).includes(x.method ?? ""));
  /* not a way to pay that can be switched on or off: never greyed */
  if (others.length)
    methods.push({
      method: "other",
      on: true,
      count: others.reduce((a, x) => a + x.n, 0),
      total: others.reduce((a, x) => a + Number(x.total), 0).toFixed(3),
      stores: byMethod?.rows.find((x) => x.every)?.other_stores ?? 0,
    });
  const all = byMethod?.rows.find((x) => x.every);
  return answer({
    result: "ok",
    rows: rows.rows,
    count: n,
    /* how many of those rows are money received, and how much */
    paid: sum.rows[0].paid,
    total: sum.rows[0].total,
    page,
    pages: Math.max(1, Math.ceil(n / PAGE)),
    methods,
    all: { count: all?.n ?? 0, total: all?.total ?? "0.000", stores: all?.stores ?? 0 },
    kinds: Object.fromEntries(KINDS.map((k) => [k, byKind?.rows.find((r) => r.kind === k)?.n ?? 0])),
    shopName: shopRow?.rows[0]?.name ?? null,
    shopNumber: shopRow?.rows[0]?.store_number ?? null,
  });
}

export const GET = staffRoute("billing", (req, staff) => payments(req, staff, false));

/* The list as rows for a CSV file, with the same filters (in the address). Like the store list's export
   (app/api/diwan/shops/export) it holds the owners' names and emails, so it needs the staff member's own password with
   it ({ myPassword }, server/staffConfirm.ts passwordAgain), a few an hour, and the activity log keeps who exported,
   when, how many rows and with which filters. */
export const POST = staffRoute("billing", async (req, staff) => {
  if (tooManyFor(`diwan-export:${staff.id}`, 10, 60)) return answer({ result: "slow-down" }, 429);
  const refused = await passwordAgain(req, staff, (await readJson(req, 1_000))?.myPassword, "payments.export");
  if (refused) return refused;
  return payments(req, staff, true);
});
