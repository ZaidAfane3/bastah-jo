import { answer, endWaitingSignIns } from "@/server/auth";
import { db } from "@/server/db";
import { notify } from "@/server/notify";
import { CHECKED_COLS, KEEP_CHECKED, keptNumber, type CheckedRow } from "@/server/phoneCheck";
import { body, notFound, reasonOf, shopId, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { inTransaction } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* Turns a merchant's 2-step sign-in off when they can't get its codes any more: they lost access to where the codes go
   (their email, or the phone they chose for them) and to their recovery codes ({ reason }, required). Only after checking who is asking, outside Diwan,
   since whoever gets this through can sign in with the password alone. Their sessions stay; the next sign-in needs
   only the password. The merchant is told, in the bell and by email in their language (notify "twoStepOff"), so one who
   never asked for it knows at once.
   Needs the staff member's own password with it ({ myPassword }, server/staffConfirm.ts passwordAgain). */
export const POST = staffRoute("shops.status", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  const reason = reasonOf(b?.reason);
  if (!reason) return answer({ result: "reason-needed" }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, "shop.totp.off");
  if (refused) return refused;
  /* its line in the log is saved with it, or neither is */
  const done = await inTransaction(async (c) => {
    /* a number of the account confirmed for its 2-step codes stays confirmed */
    const was = (await c.query(`SELECT ${CHECKED_COLS} FROM accounts WHERE id = $1 FOR UPDATE`, [id])).rows[0] as CheckedRow | undefined;
    const { rows } = await c.query(`UPDATE accounts SET totp_on = false, two_step_method = NULL, two_step_phone = NULL, totp_secret = NULL, totp_recovery = '{}', ${KEEP_CHECKED(2)} WHERE id = $1 AND totp_on RETURNING id`, [id, was ? keptNumber(was) : null]);
    if (!rows.length) return false;
    await endWaitingSignIns(id, c);
    await audit(req, staff.id, "shop.totp.off", { type: "shop", id }, reason, { store: await shopNameOf(id, c) }, c);
    return true;
  });
  if (!done) return answer({ result: "already" }, 409);
  await notify(id, "twoStepOff");
  return answer({ result: "ok" });
  /* the merchant turned it on again since: off now, never the old "ok" */
}, async (_kept, _staff, { id }) => !(await (await db()).query(`SELECT 1 FROM accounts WHERE id = $1 AND totp_on`, [id])).rows.length);
