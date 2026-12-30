import { storeToday } from "@/components/jordanTime";
import { answer } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { jordanDate } from "@/server/jordanSql";
import { emailNotice, notify } from "@/server/notify";
import { sells } from "@/server/photoCreditPay";
import { creditLine } from "@/server/photoCredits";
import { closeTransfer, foldReference, lockReference, othersOf, recordPayment, sameMoney } from "@/server/planTransfers";
import { body, notFound, reasonOf, shopNameOf } from "@/server/shopActions";
import { readSetting } from "@/server/settings";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";

export const dynamic = "force-dynamic";

/* Staff's answer to a merchant's CliQ transfer for photo credits (components/photoCredits.ts), with their own password, by the
   same rules and with the same answers as one for a theme (app/api/diwan/theme-requests/[id]):
   - { confirm: true }: the money arrived. Records the payment, adds the credits he asked for (as many as when he sent it,
     whatever the packs are now) and tells him, together or not at all. 409 "same-payment" with `payments` when this money
     seems recorded already, until each of them is in { others: [ids] };
   - { confirm: true, same: true, payment }: the payment just told is this transfer: no other is recorded. 409 "no-payment"
     when it paid for something already;
   - { refuse: true, reason }: it did not. Nothing is added, and he reads the reason word for word.
   Only a waiting transfer is answered, so confirming twice adds once: 409 "decided" with the answer it got. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = /^\d{1,18}$/.test(ctx.params.id ?? "") ? ctx.params.id : null;
  if (!id) return notFound();
  const b = await body(req);
  const confirm = b?.confirm === true;
  if (confirm === (b?.refuse === true)) return answer({ result: "invalid" }, 400);
  const same = confirm && b?.same === true;
  const samePayment = same && /^\d{1,18}$/.test(String(b?.payment ?? "")) ? String(b?.payment) : null;
  if (same && !samePayment) return answer({ result: "invalid" }, 400);
  const reason = confirm ? "" : (reasonOf(b?.reason) ?? "");
  if (!confirm && !reason) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, confirm ? "shop.payment" : "shop.payment_refused");
  if (refused) return refused;

  /* the payment, the credits, the transfer's answer, the log and the merchant's message: all kept or none */
  const c = await (await db()).connect();
  const stop = async (data: Record<string, unknown>, status = 409) => {
    await c.query("ROLLBACK");
    return answer(data, status);
  };
  let shop: string;
  let news: { kind: "creditsAdded" | "creditsRefused"; params: Record<string, string | number> };
  try {
    await c.query("BEGIN");
    /* the store first, then the transfer, in the same order as every payment of a store: two staff at once wait here */
    const { rows: owner } = await c.query(`SELECT account_id FROM photo_credit_requests WHERE id = $1`, [id]);
    if (!owner.length) return await stop({ result: "not-found" }, 404);
    shop = String(owner[0].account_id);
    await c.query(`SELECT 1 FROM shops WHERE account_id = $1 FOR UPDATE`, [shop]);
    const { rows: asked } = await c.query(`SELECT credits, amount::text AS amount, reference, status, ${jordanDate("created_at")}::text AS sent_on FROM photo_credit_requests WHERE id = $1 FOR UPDATE`, [id]);
    const r = asked[0] as { credits: number; amount: string; reference: string; status: string; sent_on: string } | undefined;
    if (!r) return await stop({ result: "not-found" }, 404);
    if (r.status !== "waiting") return await stop({ result: "decided", status: r.status });
    const target = { type: "shop", id: shop };
    const { amount, credits } = r;
    const about = { credits, amount, method: "cliq", store: await shopNameOf(shop, c) };

    if (!confirm) {
      await c.query(`UPDATE photo_credit_requests SET status = 'refused', reason = $2, decided_at = now(), decided_by = $3 WHERE id = $1`, [id, seal(reason), staff.id]);
      await audit(req, staff.id, "shop.payment_refused", target, reason, { request: id, reference: r.reference, ...about }, c);
      news = { kind: "creditsRefused", params: { credits, reason, ...(sells(await readSetting("photo_ai", c)) ? {} : { off: 1 }) } };
    } else {
      const money = { shop, amount, reference: r.reference, from: r.sent_on, to: storeToday() };
      let payment: string;
      await lockReference(c, foldReference(r.reference));
      if (same) {
        const [twin] = await sameMoney(c, money, { only: samePayment });
        if (!twin || twin.other || twin.spent || twin.months !== 0) return await stop({ result: "no-payment" });
        payment = twin.id;
        await audit(req, staff.id, "shop.payment_linked", target, null, { request: id, payment, reference: r.reference, ...about }, c);
      } else {
        const payments = await sameMoney(c, money, { others: othersOf(b?.others) });
        if (payments.length) return await stop({ result: "same-payment", payments });
        payment = await recordPayment(c, { shop, amount, method: "cliq", reference: r.reference, paidOn: storeToday(), staff: String(staff.id), note: "", months: 0, plan: null });
        await audit(req, staff.id, "shop.payment", target, null, { payment, request: id, ...about }, c);
      }
      if (!(await creditLine(c, { account: shop, kind: "added", amount: credits, request: id, staff: String(staff.id) }))) throw new Error("the credits were not added");
      await closeTransfer(c, { id, reference: r.reference }, payment, String(staff.id), "photo_credit_requests");
      news = { kind: "creditsAdded", params: { credits, amount } };
    }
    await notify(shop, news.kind, news.params, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  emailNotice(shop, news.kind, news.params);
  return answer({ result: "ok" });
});
