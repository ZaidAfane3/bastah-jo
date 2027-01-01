import type { NextRequest } from "next/server";
import { savedMobile } from "@/components/phone";
import { phoneKey } from "./crypto";
import { db } from "./db";
import { checkCodeFor, sendCodeTo, type CodeLang, type SendResult } from "./emailVerify";
import { logMerchant } from "./merchantLog";
import { readSetting } from "./settings";
import { maskPhone, whatsappOn } from "./whatsapp";

/* Whether an account's mobile is really its owner's, shown by a code sent there by WhatsApp (owner, 1 Jan 2027): after the
   emailed code at sign-up, or later in Settings (app/api/account/phone). Everything here is off until WhatsApp is set up
   on the server and Diwan's "2-step codes by WhatsApp" switch is on (whatsappCodesOn); off, no page or answer says a word of it.

   A checked number is kept as the fingerprint of the number that was checked (accounts.phone_checked_hash). It counts only
   while it is the same as the account's number, so a number changed anywhere is unchecked again by itself. Every account
   made before this is unchecked. A number already confirmed for 2-step sign-in counts too, only when it is the account's own.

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

/** What the profile's answers add about the number: nothing at all while WhatsApp codes are off */
export async function phoneState(accountId: string | number): Promise<{ phoneChecked?: boolean }> {
  if (!(await whatsappCodesOn())) return {};
  const { rows } = await (await db()).query(`SELECT ${CHECKED_COLS} FROM accounts WHERE id = $1`, [accountId]);
  return rows[0] ? { phoneChecked: phoneChecked(rows[0]) } : {};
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
  const { rowCount } = await (await db()).query(`UPDATE accounts SET phone_checked_hash = phone_hash WHERE id = $1 AND phone_hash = $2`, [accountId, r.emailHash]);
  /* the number was changed after the code went to the one before */
  if (!rowCount) return "expired";
  if (!r.again) logMerchant(accountId, "phone.checked");
  return "ok";
}
