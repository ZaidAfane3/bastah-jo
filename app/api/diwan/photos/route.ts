import { fateOf, isPhotoStyle, PHOTO_FATES, PHOTO_USD, type PhotoCreditRow, type PhotoFate, type PhotoOverview, type PhotoRow, type PhotoStoreRow } from "@/components/photoAi";
import { CREDIT_KINDS, type CreditKind } from "@/components/photoCredits";
import { planIn } from "@/components/plans";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { jordanMoment, jordanStart } from "@/server/jordanSql";
import { productNameOf } from "@/server/photoAi";
import { photoModelReady } from "@/server/photoModel";
import { readSettings } from "@/server/settings";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* Diwan's Photos page: every photo «حسّن الصورة» made (server/photoAi.ts), read only. The pictures themselves come one by
   one from ./[id]/picture, never as an address of a store.
   - ?view=overview: the month in Jordan's time: free ones made out of Bastah's most, those made with credits, failed,
     what they all cost (one that failed only when the service said it took money for it), and what stores paid for credits.
   - ?view=stores: each store that ever made one or got credits, most this month first.
   - ?view=credits: the credit history (server/photoCredits.ts), newest first, 30 at a time, by store, kind (?kind=) and Jordan
     day. Only read: no route changes or deletes a line, and the database refuses to.
   - else the photos, newest first, 30 at a time (?before=<id>), by store (?shop=), Jordan day (?from=, ?to=), style and
     what became of them (?status=). */
const PAGE = 30;
const STORES = 500;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const THIS_MONTH = `created_at >= ${jordanStart("month")}`;
const FATE_SQL: Record<PhotoFate, string> = { used: "e.status = 'used'", unused: "e.status IN ('done', 'dropped')", failed: "e.status = 'failed'", running: "e.status = 'running'" };
const numberOf = (n: unknown) => (n === null || n === undefined ? null : Number(n));

/** The day when it is one there is (31 February is not) */
const dayOf = (v: string | null): string | null => {
  if (!v || !DAY.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : null;
};

export const GET = staffRoute("shops.read", async (req) => {
  const p = req.nextUrl.searchParams;
  const pool = await db();
  const view = p.get("view");

  if (view === "overview") {
    const { photo_ai: s } = await readSettings(["photo_ai"] as const);
    const { rows } = await pool.query(
      `SELECT count(*) FILTER (WHERE status <> 'failed' AND NOT paid)::int AS made, count(*) FILTER (WHERE status <> 'failed' AND paid)::int AS paid, count(*) FILTER (WHERE status = 'failed')::int AS failed,
              COALESCE(sum(CASE WHEN status IN ('done', 'used', 'dropped') THEN COALESCE(cost, $1::numeric) ELSE cost END), 0)::float AS cost,
              (SELECT COALESCE(sum(pay.amount), 0)::float FROM payments pay JOIN photo_credit_requests r ON r.payment_id = pay.id WHERE r.decided_at >= ${jordanStart("month")}) AS income
         FROM photo_edits WHERE ${THIS_MONTH}`,
      [PHOTO_USD],
    );
    const out: PhotoOverview = { made: rows[0].made, paid: rows[0].paid, incomeJod: rows[0].income, total: s.total, failed: rows[0].failed, costUsd: rows[0].cost, keepDays: s.keepDays, on: s.on, ready: photoModelReady() };
    return answer({ result: "ok", ...out });
  }

  if (view === "stores") {
    const { photo_ai: s, plans } = await readSettings(["photo_ai", "plans"] as const);
    const { rows } = await pool.query(
      `SELECT x.*, COALESCE(s.name, '') AS shop, a.name AS owner, s.store_number, s.plan
         FROM (SELECT account_id, sum(used)::int AS used, sum(paid)::int AS paid, sum(made)::int AS made, max(last) AS last, sum(credits)::int AS credits, sum(bought)::int AS bought
                 FROM (SELECT account_id, count(*) FILTER (WHERE status <> 'failed' AND NOT paid AND ${THIS_MONTH}) AS used, count(*) FILTER (WHERE status <> 'failed' AND paid AND ${THIS_MONTH}) AS paid,
                              count(*) FILTER (WHERE status <> 'failed') AS made, max(created_at) AS last, 0 AS credits, 0 AS bought FROM photo_edits GROUP BY account_id
                       UNION ALL
                       SELECT account_id, 0, 0, 0, NULL, sum(amount), COALESCE(sum(amount) FILTER (WHERE kind = 'added'), 0) FROM photo_credits GROUP BY account_id) both_
                GROUP BY account_id) x
         JOIN accounts a ON a.id = x.account_id LEFT JOIN shops s ON s.account_id = x.account_id
        ORDER BY x.used + x.paid DESC, x.made DESC, x.last DESC NULLS LAST, x.account_id DESC LIMIT ${STORES}`,
    );
    return answer({
      result: "ok",
      rows: rows.map(
        (r): PhotoStoreRow => ({
          id: String(r.account_id),
          shop: r.shop,
          owner: r.owner,
          storeNumber: numberOf(r.store_number),
          used: r.used,
          limit: s.limits[planIn(plans, { plan: r.plan ?? null })],
          credits: r.credits,
          bought: r.bought,
          all: r.made,
          last: r.last ? new Date(r.last).toISOString() : null,
        }),
      ),
    });
  }

  const credits = view === "credits";
  const where: string[] = [];
  const args: unknown[] = [];
  const add = (v: unknown) => `$${args.push(v)}`;
  const shop = p.get("shop") ?? "";
  const oneShop = /^\d{1,18}$/.test(shop);
  if (oneShop) where.push(`e.account_id = ${add(shop)}`);
  const from = dayOf(p.get("from"));
  const to = dayOf(p.get("to"));
  if (from) where.push(`e.created_at >= ${jordanMoment(`${add(from)}::date`)}`);
  if (to) where.push(`e.created_at < ${jordanMoment(`${add(to)}::date + 1`)}`);
  const style = p.get("style");
  if (!credits && isPhotoStyle(style)) where.push(`e.style = ${add(style)}`);
  const fate = p.get("status") as PhotoFate;
  if (!credits && PHOTO_FATES.includes(fate)) where.push(FATE_SQL[fate]);
  const kind = p.get("kind") as CreditKind;
  if (credits && CREDIT_KINDS.includes(kind)) where.push(`e.kind = ${add(kind)}`);
  const before = p.get("before") ?? "";
  if (/^\d{1,18}$/.test(before)) where.push(`e.id < ${add(before)}`);
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [list, one] = await Promise.all([
    credits
      ? pool.query(
          `SELECT e.id, e.account_id, e.kind, e.amount, e.balance, e.reason, e.created_at, st.name AS by, pay.amount::float AS jod, r.amount::float AS asked, r.reference, ph.product_name,
                  COALESCE(s.name, '') AS shop, a.name AS owner, s.store_number
             FROM photo_credits e JOIN accounts a ON a.id = e.account_id LEFT JOIN shops s ON s.account_id = e.account_id
                  LEFT JOIN staff st ON st.id = e.staff_id LEFT JOIN photo_credit_requests r ON r.id = e.request_id LEFT JOIN payments pay ON pay.id = r.payment_id
                  LEFT JOIN photo_edits ph ON ph.id = e.edit_id
            ${whereSql} ORDER BY e.id DESC LIMIT ${PAGE + 1}`,
          args,
        )
      : pool.query(
      `SELECT e.id, e.account_id, e.product_name, e.style, e.prompt, e.model, e.status, e.problem, e.cost::float AS cost, e.paid, e.created_at,
              (e.picture IS NOT NULL OR EXISTS (SELECT 1 FROM media m WHERE m.id = e.result_id AND m.account_id = e.account_id)) AS kept,
              COALESCE(s.name, '') AS shop, a.name AS owner, s.store_number
         FROM photo_edits e JOIN accounts a ON a.id = e.account_id LEFT JOIN shops s ON s.account_id = e.account_id
        ${whereSql} ORDER BY e.id DESC LIMIT ${PAGE + 1}`,
      args,
    ),
    /* the store's name, for the note above a list narrowed to it, also when it has no photo */
    oneShop ? pool.query(`SELECT COALESCE(NULLIF(s.name, ''), a.name) AS name, s.store_number FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = $1`, [shop]) : null,
  ]);
  const shown = list.rows.slice(0, PAGE);
  return answer({
    result: "ok",
    shop: one?.rows[0] ? { name: one.rows[0].name, number: one.rows[0].store_number } : null,
    rows: shown.map((r): PhotoRow | PhotoCreditRow => {
      const of = { id: String(r.id), shopId: String(r.account_id), shop: r.shop, owner: r.owner, storeNumber: numberOf(r.store_number), at: new Date(r.created_at).toISOString() };
      if (credits) return { ...of, kind: r.kind as CreditKind, amount: r.amount, balance: r.balance, by: r.by, reason: r.reason, paid: r.reference === null ? null : { jod: r.jod ?? r.asked, reference: r.reference }, product: productNameOf(r.product_name ?? "") };
      return {
        ...of,
        product: productNameOf(r.product_name),
        style: r.style,
        prompt: r.prompt,
        model: r.model,
        fate: fateOf(r.status),
        paid: r.paid,
        problem: r.problem,
        costUsd: r.cost,
        kept: r.kept,
      };
    }),
    next: list.rows.length > PAGE ? String(shown[shown.length - 1].id) : null,
  });
});
