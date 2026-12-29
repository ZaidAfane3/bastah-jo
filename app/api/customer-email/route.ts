import { answer, readJson, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* One customer's whole email, for a press on the hidden one ("saa***@gmail.com", components/HiddenEmail.tsx; owner, 29 Dec
   2026). Every list still sends emails hidden (components/safeEmail.ts): the whole address is given one at a time, only of
   the signed-in merchant's own order, abandoned cart or contact-form message, and PER_HOUR times an hour, so nobody who
   opens his dashboard for a moment can take the whole list of his customers with him.
   POST { from: "order" | "cart" | "message", id } -> 200 { email }, 400 "invalid", 404 "none", 429 "slow-down". */
const PER_HOUR = 60;

/* $1 the row, $2 the account it must belong to; the addresses come back opened by db() */
const FROM: Record<string, string> = {
  order: `SELECT customer_email AS email FROM store_orders WHERE id = $1 AND account_id = $2`,
  cart: `SELECT email FROM store_carts WHERE id = $1 AND account_id = $2`,
  message: `SELECT params FROM notifications WHERE id = $1 AND account_id = $2 AND kind = 'contactMessage'`,
};

export const POST = merchantRoute(async (req, me) => {
  const b = await readJson(req, 1_000);
  const id = String(b?.id ?? "");
  const sql = typeof b?.from === "string" && Object.hasOwn(FROM, b.from) ? FROM[b.from] : null;
  if (!sql || !/^\d{1,18}$/.test(id)) return answer({ result: "invalid" }, 400);
  if (tooManyFor(`customer-email:${me.id}`, PER_HOUR, 60)) return answer({ result: "slow-down" }, 429);
  const { rows } = await (await db()).query(sql, [id, me.id]);
  const email = String(rows[0]?.email ?? rows[0]?.params?.email ?? "");
  if (!email.includes("@")) return answer({ result: "none" }, 404);
  return answer({ result: "ok", email });
});
