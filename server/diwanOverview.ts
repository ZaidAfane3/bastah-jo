import type { Pool } from "pg";
import { jordanClock, jordanMoment } from "./jordanSql";
import { SALE_MOVES_SQL } from "./orderSql";

/* The numbers of Diwan's first page (app/api/diwan/overview), also read by «Diwan في Claude» (server/staffConnect/tools.ts),
   so both always say the same. Counts and totals only. */

type Q = Pick<Pool, "query">;

/** How many stores there are, by what they did */
export const storeCounts = async (q: Q): Promise<{ total: number; new_week: number; active: number; suspended: number; published: number }> =>
  (await q.query(`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE s.created_at > now() - interval '7 days')::int AS new_week,
             /* active: a store that isn't suspended and whose owner came in during the last 14 days (a suspended store is
                never counted as active, QA 169) */
             count(*) FILTER (WHERE s.last_seen_at > now() - interval '14 days' AND s.status <> 'suspended')::int AS active,
             count(*) FILTER (WHERE s.status = 'suspended')::int AS suspended,
             /* published: opened to customers at least once (opened_at). A store whose setup is saved but that waits
                closed for its merchant to open it («جاهز، لم يُفتح بعد», since 15 Dec 2026) is not counted */
             count(*) FILTER (WHERE s.opened_at IS NOT NULL)::int AS published
        FROM shops s`)).rows[0];

/** What waits for staff, counted */
export const waitingCounts = async (q: Q): Promise<{ tickets: number; feedback: number; reports: number; documents: number; proofs: number; transfers: number }> =>
  (await q.query(`
      /* tickets: the support tickets the Tickets page lists under "Needs work" (bug reports and ideas have their own
         board): every one not solved or closed. proofs: courier proofs waiting on Documents. */
      SELECT (SELECT count(*) FROM tickets WHERE kind = 'support' AND status NOT IN ('resolved', 'closed'))::int AS tickets,
             (SELECT count(*) FROM tickets WHERE kind IN ('bug', 'idea') AND status NOT IN ('resolved', 'closed'))::int AS feedback,
             /* the reports the Store reports page opens on: new, and the ones being checked */
             (SELECT count(*) FROM store_reports WHERE status IN ('new', 'checking'))::int AS reports,
             (SELECT count(*) FROM documents WHERE status = 'waiting' AND removed_at IS NULL AND NOT draft)::int AS documents,
             (SELECT count(*) FROM documents WHERE kind = 'courier_proof' AND status = 'waiting' AND removed_at IS NULL AND NOT draft)::int AS proofs,
             /* merchants' CliQ transfers for a plan, a theme or photo credits, waiting at the top of Payments */
             ((SELECT count(*) FROM plan_requests WHERE status = 'waiting') + (SELECT count(*) FROM theme_requests WHERE status = 'waiting')
               + (SELECT count(*) FROM photo_credit_requests WHERE status = 'waiting'))::int AS transfers`)).rows[0];

/** Every store's sales in the last `days` days, a bar a day, or (null) the last 12 months, a bar a month.
   One bucket per day (or month) in Jordan's time, empty ones included, oldest first. The big number (sum) is the sum
       of the bars: the same calendar days (or months, for All: the last 12), not a rolling "now minus N days" */
export async function platformSales(q: Q, days: number | null): Promise<{ total: string; unit: "day" | "month"; bars: { at: string; total: string }[] }> {
  const unit = days ? "day" : "month";
  /* the first bar's day or month, in Jordan's time */
  const first = `(date_trunc('${unit}', ${jordanClock("now()")}) - ($1::int - 1) * interval '1 ${unit}')`;
  const { rows } = await q.query(
    `WITH b AS (
       SELECT generate_series(${first}, date_trunc('${unit}', ${jordanClock("now()")}), interval '1 ${unit}') AS at),
     m AS (
       SELECT date_trunc('${unit}', ${jordanClock("x.at")}) AS at, sum(x.amount) AS amount
         FROM ${SALE_MOVES_SQL(jordanMoment(first))} x GROUP BY 1)
     SELECT to_char(b.at, 'YYYY-MM-DD') AS at, COALESCE(m.amount, 0)::numeric(14, 3) AS total, COALESCE(sum(m.amount) OVER (), 0)::numeric(14, 3) AS sum
       FROM b LEFT JOIN m ON m.at = b.at ORDER BY b.at`,
    [days ?? 12],
  );
  return { total: rows[0].sum, unit, bars: rows.map((r) => ({ at: r.at, total: r.total })) };
}
