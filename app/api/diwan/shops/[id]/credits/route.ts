import { changeOf } from "@/components/photoCredits";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { emailNotice, notify } from "@/server/notify";
import { adjustCredits, creditsOf } from "@/server/photoCredits";
import { body, notFound, reasonOf, shopId, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";

export const dynamic = "force-dynamic";

/* A store's photo credits added or removed by hand (components/diwan/CreditsChange.tsx; server/photoCredits.ts). Never a
   payment: none is recorded, and the income from packs stays as it is. */

/* GET ?change=20 (or -20): what he has now and what he would have after, for the form to show before anything is saved:
   { balance, change, after }. `after` null: it would take more than he has. Without a change: what he has now. */
export const GET = staffRoute("billing", async (req, _staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const asked = req.nextUrl.searchParams.get("change");
  const change = asked === null ? 0 : /^-?\d{1,6}$/.test(asked) ? changeOf(Number(asked)) : null;
  if (change === null) return answer({ result: "invalid" }, 400);
  const balance = await creditsOf(id, await db());
  return answer({ result: "ok", balance, change, after: balance + change >= 0 ? balance + change : null });
});

/* Does it: { change, was, reason, myPassword }. `was` is the balance the form showed: 409 "changed" with `balance` when it is
   another now, so nothing is saved that staff did not see. 409 "too-few" with `balance`: he hasn't that many, and none is
   taken. The same press sent twice does it once (server/onceKey.ts, through staffRoute). The line, the activity log's and
   the merchant's message are kept together or not at all; he is told the number and his balance, never the reason or who. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  const change = changeOf(b?.change);
  const was = b?.was;
  if (change === null || typeof was !== "number" || !Number.isInteger(was)) return answer({ result: "invalid" }, 400);
  const reason = reasonOf(b?.reason);
  if (!reason) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, "shop.credits");
  if (refused) return refused;

  const c = await (await db()).connect();
  let news: { credits: number; balance: number };
  try {
    await c.query("BEGIN");
    const done = await adjustCredits(c, { account: id, change, was, staff: String(staff.id), reason });
    if (done.result !== "ok") {
      await c.query("ROLLBACK");
      return answer(done, 409);
    }
    news = { credits: change, balance: done.balance };
    await audit(req, staff.id, "shop.credits", { type: "shop", id }, reason, { change, before: { credits: was }, after: { credits: done.balance }, store: await shopNameOf(id, c) }, c);
    await notify(id, "creditsAdjusted", news, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  emailNotice(id, "creditsAdjusted", news);
  return answer({ result: "ok", balance: news.balance });
});
