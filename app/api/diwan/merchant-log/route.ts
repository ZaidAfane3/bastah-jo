import type { NextRequest } from "next/server";
import { groupOf, MERCHANT_GROUPS, shownGroups } from "@/components/diwan/logGroups";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { MERCHANT_ACTIONS } from "@/server/merchantLog";
import { MERCHANT_LOG_SELECT, merchantLines } from "@/server/merchantLogRead";
import { staffRoute } from "@/server/staff";
import { addDays, ID, logSearch, PAGE, shopName } from "../logFilters";

export const dynamic = "force-dynamic";

/* The merchant log (server/merchantLog.ts): what merchants did with their accounts and stores, newest first, 50 at a
   time ("Load more" asks for the lines before the last one shown, ?before=). Filters: ?shop= (one store), ?action=
   (one kind of line) or ?show= (groups of them, "account,store"; "all" for every line; without either, all but signing in
   and out, which would fill the log), ?from= and ?to= (days, both included). Every value
   is a parameter of the query. */
export const GET = staffRoute("shops.read", async (req: NextRequest) => {
  const q = req.nextUrl.searchParams;
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replace("?", `$${params.length}`));
  };
  const shop = q.get("shop") ?? "";
  if (ID.test(shop)) add("l.account_id = ?", shop);
  const action = q.get("action") ?? "";
  const show = q.get("show") ?? "";
  const groups = shownGroups(show, MERCHANT_GROUPS);
  if ((MERCHANT_ACTIONS as readonly string[]).includes(action)) add("l.action = ?", action);
  else if (groups.length) add("l.action = ANY(?)", MERCHANT_ACTIONS.filter((a) => groups.includes(groupOf(MERCHANT_GROUPS, a) ?? "")));
  else if (show !== "all") add("l.action <> ALL(?)", MERCHANT_ACTIONS.filter((a) => groupOf(MERCHANT_GROUPS, a) === "signin"));
  if (!addDays(q, "l.at", add)) return answer({ result: "invalid" }, 400);
  /* ?q=: the store's name, its owner's, or the kind of line */
  const find = logSearch(q);
  if (find) {
    params.push(find);
    const n = `$${params.length}`;
    where.push(`(s.name ILIKE ${n} OR a.name ILIKE ${n} OR l.action ILIKE ${n})`);
  }
  const before = q.get("before") ?? "";
  if (ID.test(before)) add("l.id < ?", before);

  const pool = await db();
  const { rows } = await pool.query(`${MERCHANT_LOG_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY l.id DESC LIMIT ${PAGE + 1}`, params);
  const page = rows.slice(0, PAGE);
  const [lines, store] = await Promise.all([
    merchantLines(pool, page),
    shopName(shop),
  ]);
  return answer({
    rows: lines,
    next: rows.length > PAGE ? String(page[page.length - 1].id) : null,
    actions: MERCHANT_ACTIONS,
    shopName: store,
  });
});
