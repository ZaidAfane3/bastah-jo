import type { NextRequest } from "next/server";
import { savedMobile } from "@/components/phone";
import { phoneKey } from "./crypto";
import { db } from "./db";
import { checkCodeFor, sendCodeTo, type CodeLang, type SendResult } from "./emailVerify";
import { logMerchant } from "./merchantLog";
import { notify, type NotifyKind } from "./notify";
import { readSetting } from "./settings";
import { maskPhone, whatsappOn } from "./whatsapp";

/* Whether an account's mobile is really its owner's, shown by a code sent there by WhatsApp (owner, 1 Jan 2027): after the
   emailed code at sign-up, or later in Settings (app/api/account/phone). Everything here is off until WhatsApp is set up
   on the server and Diwan's "2-step codes by WhatsApp" switch is on (whatsappCodesOn); off, no page or answer says a word of it.

   A checked number is kept as the fingerprint of the number that was checked (accounts.phone_checked_hash). It counts only
   while it is the same as the account's number, so a number changed anywhere is unchecked again by itself. Every account
   made before this is unchecked. A number already confirmed for 2-step sign-in counts too, only when it is the account's own.

   Confirming it in Settings needs the account's password (app/api/account/phone), and the owner hears of a number that was
   confirmed, and of a confirmed one that was changed, in the bell and by email (notify "phoneConfirmed", "phoneChanged"): either could let someone else
   in with a forgotten password's code.

   What it opens: a forgotten password's code may go to a CHECKED number by WhatsApp (server/passwordReset.ts). Never to an
   unchecked one: a mistyped number, or someone else's, would hand its owner the store. */

/** Codes may go by WhatsApp at sign-up, in Settings and for a forgotten password. Stricter than the 2-step choice
    (server/twoStep.ts phoneMethodOn), which the dev server also has without WhatsApp, in its console. */
export async function whatsappCodesOn(): Promise<boolean> {
  return whatsappOn() && (await readSetting("two_step_phone")).on;
}

/** What phoneChecked reads of an account, as opened by db() */
export const CHECKED_COLS = "phone_hash, phone_checked_hash, two_step_method, two_step_phone";
export type CheckedRow = { phone_hash: string | null; phone_checked_hash: string | null; two_step_method: string | null; two_step_phone: string | null };

/** The account's own number was shown to be its owner's */
export function phoneChecked(a: CheckedRow): boolean {
  if (!a.phone_hash) return false;
  if (a.phone_checked_hash === a.phone_hash) return true;
  return a.two_step_method === "phone" && !!a.two_step_phone && phoneKey(a.two_step_phone) === a.phone_hash;
}

/** What turning 2-step sign-in off writes, in the same UPDATE, so that a number confirmed for it stays confirmed: its
    only sign may be the 2-step phone that goes. `n`: the place of keptNumber's value among the query's. */
export const KEEP_CHECKED = (n: number) => `phone_checked_hash = CASE WHEN phone_hash = $${n} THEN phone_hash ELSE phone_checked_hash END`;
/** The fingerprint of the account's number when it is checked as the row was read. A number changed since is not kept. */
export const keptNumber = (a: CheckedRow): string | null => (phoneChecked(a) ? a.phone_hash : null);

/** What the profile's answers add about the number: nothing at all while WhatsApp codes are off. Never an error: it comes
    with a profile already read or saved, and the page then only doesn't show the number's card. */
export async function phoneState(accountId: string | number): Promise<{ phoneChecked?: boolean }> {
  try {
    if (!(await whatsappCodesOn())) return {};
    const { rows } = await (await db()).query(`SELECT ${CHECKED_COLS} FROM accounts WHERE id = $1`, [accountId]);
    return rows[0] ? { phoneChecked: phoneChecked(rows[0]) } : {};
  } catch (e) {
    console.error("[phone-check] whether a number is confirmed could not be read:", e instanceof Error ? e.message : "unknown");
    return {};
  }
}

/* The number is already confirmed (or changed): a notice that could not be written never turns that into an error */
async function tell(accountId: string | number, kind: NotifyKind, params: Record<string, string>) {
  try {
    await notify(accountId, kind, params);
  } catch (e) {
    console.error(`[phone-check] the ${kind} notice could not be written:`, e instanceof Error ? e.message : "unknown");
  }
}

/** After a new number was saved on the profile: tells the owner when the one before was confirmed, and when the new one is
    from the start (the phone of the account's 2-step codes). `was`: the account before, with its phone. Nothing while
    WhatsApp codes are off: no number opens anything then. Never an error. */
export async function tellNumberChanged(accountId: string | number, was: CheckedRow & { phone: string }, phone: string): Promise<void> {
  try {
    if (!(await whatsappCodesOn())) return;
  } catch {
    return;
  }
  const to = maskPhone(phone);
  if (phoneChecked(was)) await tell(accountId, "phoneChanged", { from: maskPhone(savedMobile(String(was.phone ?? ""))), to });
  if (phoneChecked({ ...was, phone_hash: phoneKey(phone), phone_checked_hash: null })) await tell(accountId, "phoneConfirmed", { to });
}

const refOf = (accountId: string | number) => `pn:${accountId}`;

export type PhoneCodeSent = { sent: SendResult | "checked" | "gone"; to: string };

/** Sends a code by WhatsApp to the account's own number, as the database has it (never one the page names). "checked": it
    already is, nothing was sent. `to`: the number, partly hidden. */
export async function sendPhoneCode(req: NextRequest, accountId: string | number, lang: CodeLang): Promise<PhoneCodeSent> {
  const { rows } = await (await db()).query(`SELECT phone, ${CHECKED_COLS} FROM accounts WHERE id = $1`, [accountId]);
  const phone = rows[0] ? savedMobile(String(rows[0].phone ?? "")) : "";
  if (!phone) return { sent: "gone", to: "" };
  const to = maskPhone(phone);
  if (phoneChecked(rows[0])) return { sent: "checked", to };
  return { sent: await sendCodeTo(req, "phone", refOf(accountId), { by: "phone", to: phone }, lang), to };
}

/** Checks the code typed, and marks the number it went to as checked when it is still the account's */
export async function checkPhoneCode(accountId: string | number, code: string): Promise<"ok" | "wrong" | "expired" | "too-many" | "locked"> {
  const ref = refOf(accountId);
  let r = await checkCodeFor(ref, code);
  /* the same right code sent twice at once: asked once more, the code just used is known again */
  if (r.result === "expired") r = await checkCodeFor(ref, code);
  if (r.result !== "ok") return r.result;
  const { rows } = await (await db()).query(
    `UPDATE accounts a SET phone_checked_hash = a.phone_hash
       FROM (SELECT id, phone_checked_hash AS was FROM accounts WHERE id = $1 FOR UPDATE) b
      WHERE a.id = b.id AND a.phone_hash = $2 RETURNING a.phone, b.was`,
    [accountId, r.emailHash],
  );
  /* the number was changed after the code went to the one before */
  if (!rows[0]) return "expired";
  /* said once, by the request that confirmed it */
  if (rows[0].was !== r.emailHash) {
    logMerchant(accountId, "phone.checked");
    await tell(accountId, "phoneConfirmed", { to: maskPhone(savedMobile(String(rows[0].phone ?? ""))) });
  }
  return "ok";
}
