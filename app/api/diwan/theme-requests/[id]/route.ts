import { latin } from "@/components/digits";
import { storeToday } from "@/components/jordanTime";
import { answer } from "@/server/auth";
import { plainText, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { jordanDate } from "@/server/jordanSql";
import { logMerchant } from "@/server/merchantLog";
import { emailNotice, notify } from "@/server/notify";
import { closeTransfer, findTwins, foldReference, lockReference } from "@/server/planTransfers";
import { body, notFound, reasonOf, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { themeNames } from "@/server/themeNames";

export const dynamic = "force-dynamic";

/* Staff's answer to a merchant's CliQ transfer for a theme (components/themePay.ts), with their own password, by the same
   rules as one for a plan (app/api/diwan/plan-requests/[id]):
   - { confirm: true }: the money arrived. Records the payment, gives the theme and tells the merchant, together or not at
     all. 409 "same-payment" with `payments`, nothing saved, when this money seems recorded already, for a plan, a theme or
     by hand (server/planTransfers.ts findTwins); recorded all the same when { again: true } is sent;
   - { confirm: true, same: true, payment }: the payment just told (its id), of this same store, is this transfer: it buys
     the theme and no other is recorded. Only one that gave nothing yet: 409 "no-payment" when it paid for a plan or for
     another theme, or is no longer one it could be;
   - { refuse: true, reason }: it did not. The merchant reads the reason word for word, in his bell and by email.
   The theme is given at the amount he was asked for and paid, whatever its price is now, and also when staff took it out of
   the theme store meanwhile. Only a waiting transfer is answered: 409 "decided" with the answer it got. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = /^\d{1,18}$/.test(ctx.params.id ?? "") ? ctx.params.id : null;
  if (!id) return notFound();
  const b = await body(req);
  const confirm = b?.confirm === true;
  if (confirm === (b?.refuse === true)) return answer({ result: "invalid" }, 400);
  /* the payment he says it is */
  const same = confirm && b?.same === true;
  const samePayment = same && /^\d{1,18}$/.test(String(b?.payment ?? "")) ? String(b?.payment) : null;
  if (same && !samePayment) return answer({ result: "invalid" }, 400);
  const reason = confirm ? "" : (reasonOf(b?.reason) ?? "");
  if (!confirm && !reason) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, confirm ? "shop.payment" : "shop.payment_refused");
  if (refused) return refused;

  /* the payment, the theme, the transfer's answer, the log and the merchant's message: all kept or none */
  const c = await (await db()).connect();
  const stop = async (data: Record<string, unknown>, status = 409) => {
    await c.query("ROLLBACK");
    return answer(data, status);
  };
  let tell: () => void;
  try {
    await c.query("BEGIN");
    /* the store first, then the transfer, in the same order as every payment of a store: two staff at once wait here */
    const { rows: owner } = await c.query(`SELECT account_id FROM theme_requests WHERE id = $1`, [id]);
    if (!owner.length) return await stop({ result: "not-found" }, 404);
    const shop = String(owner[0].account_id);
    await c.query(`SELECT 1 FROM shops WHERE account_id = $1 FOR UPDATE`, [shop]);
    const { rows: asked } = await c.query(`SELECT theme_id, amount::text AS amount, reference, status, ${jordanDate("created_at")}::text AS sent_on FROM theme_requests WHERE id = $1 FOR UPDATE`, [id]);
    const r = asked[0] as { theme_id: string; amount: string; reference: string; status: string; sent_on: string } | undefined;
    if (!r) return await stop({ result: "not-found" }, 404);
    if (r.status !== "waiting") return await stop({ result: "decided", status: r.status });
    const target = { type: "shop", id: shop };
    const { amount } = r;
    const store = await shopNameOf(shop, c);
    const name = await themeNames(c, r.theme_id);
    const about = { theme: r.theme_id, themeName: name, amount, method: "cliq", store };
    const said = { theme: r.theme_id, nameEn: name.en, nameAr: name.ar };
    const money = { shop, amount, reference: r.reference, sentOn: r.sent_on };

    if (!confirm) {
      await c.query(`UPDATE theme_requests SET status = 'refused', reason = $2, decided_at = now(), decided_by = $3 WHERE id = $1`, [id, seal(reason), staff.id]);
      await audit(req, staff.id, "shop.payment_refused", target, reason, { request: id, reference: r.reference, ...about }, c);
      const why = { ...said, reason };
      await notify(shop, "themePaymentRefused", why, c);
      tell = () => emailNotice(shop, "themePaymentRefused", why);
    } else {
      let payment: string;
      if (same) {
        const [twin] = await findTwins(c, money, samePayment);
        if (!twin || twin.other || twin.theme || twin.months !== 0) return await stop({ result: "no-payment" });
        payment = twin.id;
        await audit(req, staff.id, "shop.payment_linked", target, null, { request: id, payment, reference: r.reference, ...about }, c);
      } else {
        await lockReference(c, foldReference(r.reference));
        if (b?.again !== true) {
          /* the same money marked by hand already, sent for a plan too, sent twice, or another store's transfer */
          const payments = await findTwins(c, money);
          if (payments.length) return await stop({ result: "same-payment", payments });
        }
        const { rows: paid } = await c.query(
          `INSERT INTO payments (account_id, amount, method, reference, paid_on, marked_by, note, months) VALUES ($1, $2, 'cliq', $3, $4::date, $5, '', 0) RETURNING id`,
          [shop, amount, plainText(latin(r.reference)), storeToday(), staff.id],
        );
        payment = String(paid[0].id);
        await audit(req, staff.id, "shop.payment", target, null, { payment, request: id, ...about }, c);
      }
      /* he has it with no payment already (it was free for a while as this waited): that row becomes the one he paid for */
      const { rowCount } = await c.query(
        `INSERT INTO theme_purchases (account_id, theme_id, price, method, payment_id) VALUES ($1, $2, $3, 'cliq', $4)
         ON CONFLICT (account_id, theme_id) DO UPDATE SET price = EXCLUDED.price, method = EXCLUDED.method, paid_at = now(), payment_id = EXCLUDED.payment_id
           WHERE theme_purchases.payment_id IS NULL`,
        [shop, r.theme_id, amount, payment],
      );
      if (!rowCount) return await stop({ result: "owned" });
      await closeTransfer(c, id, payment, String(staff.id), "theme_requests");
      const news = { ...said, amount };
      await notify(shop, "themePaid", news, c);
      tell = () => {
        emailNotice(shop, "themePaid", news);
        logMerchant(shop, "theme.bought", { theme: r.theme_id, price: Number(amount) });
      };
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  tell();
  return answer({ result: "ok" });
});
