import type { PhotoAiSetting } from "@/components/photoAi";
import { packPrice, type CreditRequest, type PhotoCreditsInfo } from "@/components/photoCredits";
import { samePrice } from "@/components/themePay";
import { plainText } from "./crypto";
import { db } from "./db";
import { freePhotos, photoAiOn } from "./photoAi";
import { creditLines, creditsOf } from "./photoCredits";
import { cliqOf } from "./themePay";
import { readSetting, type Reader } from "./settings";
import { storeNumberText } from "./storeNumber";
import { inTransaction } from "./tickets";
import { ownReceipt, receiptOf } from "./transferReceipts";

/* The merchant's side of buying photo credits by CliQ (components/photoCredits.ts): what his page shows, the request he sends
   once he paid, and another one in its place while it waits. Staff confirm or refuse it (app/api/diwan/photo-credit-requests),
   and only then are the credits his. The same rules as a theme's (server/themePay.ts). */

/* none is sold while «حسّن الصورة» is off, or makes none for anyone (Bastah's total is 0 in Diwan) */
export const sells = (ai: PhotoAiSetting): boolean => photoAiOn(ai) && ai.total > 0;

/** His last request. A received one is told for 2 days, a refused one until he sends another. */
async function requestOf(accountId: string, q: Reader): Promise<CreditRequest | null> {
  const { rows } = await q.query(
    `SELECT r.id, r.credits, r.amount, r.reference, r.status, r.reason, r.created_at, t.public_id AS receipt_public, t.name AS receipt_name,
            r.status = 'received' AND r.decided_at < now() - interval '2 days' AS over
       FROM photo_credit_requests r JOIN transfer_receipts t ON t.id = r.receipt_id WHERE r.account_id = $1 ORDER BY r.id DESC LIMIT 1`,
    [accountId],
  );
  const r = rows[0];
  if (!r || r.over) return null;
  return { id: String(r.id), credits: Number(r.credits), amount: Number(r.amount), reference: String(r.reference), sentAt: new Date(r.created_at as string).toISOString(), status: r.status as CreditRequest["status"], reason: String(r.reason ?? ""), receipt: receiptOf(r) };
}

export async function photoCreditsInfo(accountId: string): Promise<PhotoCreditsInfo> {
  const pool = await db();
  const [ai, sold] = await Promise.all([readSetting("photo_ai", pool), readSetting("photo_credits", pool)]);
  /* first: a photo that was cut off gives its credit back before the balance is read */
  const free = await freePhotos(accountId, ai, pool);
  const [credits, cliq, shop, request, lines] = await Promise.all([creditsOf(accountId, pool), cliqOf(pool), pool.query(`SELECT store_number FROM shops WHERE account_id = $1`, [accountId]), requestOf(accountId, pool), creditLines(accountId, pool)]);
  return { on: sells(ai), ...free, credits, cliq, storeNumber: storeNumberText(shop.rows[0]?.store_number), packs: sold.packs.map((n) => ({ credits: n, price: packPrice(sold, n) })), request, ...lines };
}

export type CreditsAsked =
  | { result: "ok"; request: CreditRequest }
  | { result: "off" | "waiting" | "decided" | "not-open" | "no-store" | "cliq-changed" | "pack-gone" | "no-receipt" }
  | { result: "price-changed"; price: number };

/** "I've paid": a pack of `credits` photos at `price` to `cliq`, as the page showed them, with the transfer's number and its
    receipt. The price is worked out here from Diwan's setting: the page's only says what he saw, and another one is refused.
    One waits at a time. `replaces`: the waiting request this one takes the place of, by the same rules as a theme's
    (server/themePay.ts askTheme); allowed also while «حسّن الصورة» is off, so a wrong number can be put right, and at the price it was sent with. */
export const askCredits = (accountId: string, ask: { credits: number; price: number; reference: string; cliq: string; receipt: string | null; replaces?: string }): Promise<CreditsAsked> =>
  inTransaction(async (c): Promise<CreditsAsked> => {
    /* held until the end: never sent, replaced or answered at the same moment as another (Diwan's answer locks it too) */
    if (!(await c.query(`SELECT 1 FROM shops WHERE account_id = $1 FOR UPDATE`, [accountId])).rows.length) return { result: "no-store" };
    const { cliq } = await cliqOf(c);
    if (!cliq) return { result: "not-open" };
    const last = await requestOf(accountId, c);
    const old = last?.status === "waiting" ? last.id : null;
    if (old !== null && old !== ask.replaces) return { result: "waiting" };
    if (old === null && ask.replaces && (await c.query(`SELECT 1 FROM photo_credit_requests WHERE account_id = $1 AND id = $2`, [accountId, ask.replaces])).rows.length) return { result: "decided" };
    if (old === null && !sells(await readSetting("photo_ai", c))) return { result: "off" };
    if (ask.cliq !== cliq) return { result: "cliq-changed" };
    const sold = await readSetting("photo_credits", c);
    /* corrected while it waits: the pack he paid for stays at the price it had when he asked (owner's rule) */
    const kept = old !== null && last?.credits === ask.credits;
    if (!kept && !sold.packs.includes(ask.credits)) return { result: "pack-gone" };
    const price = kept ? last.amount : packPrice(sold, ask.credits);
    if (!samePrice(ask.price, price)) return { result: "price-changed", price };
    const receipt = ask.receipt ? await ownReceipt(accountId, ask.receipt, c) : null;
    if (!receipt) return { result: "no-receipt" };
    const sent = old === null ? null : (await c.query(`DELETE FROM photo_credit_requests WHERE account_id = $1 AND id = $2 AND status = 'waiting' RETURNING created_at::text AS at`, [accountId, old])).rows[0].at;
    await c.query(`INSERT INTO photo_credit_requests (account_id, credits, amount, reference, created_at, asked_at, receipt_id) VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, now()), now(), $6)`, [accountId, ask.credits, price, plainText(ask.reference), sent, receipt]);
    const request = await requestOf(accountId, c);
    if (!request) throw new Error("the credit request just saved can't be read");
    return { result: "ok", request };
  });

/** Whether the request a kept answer names still stands (server/onceKey.ts): refused or replaced since, the same number sent
    again is a new request */
export async function creditRequestStands(accountId: string, id: unknown): Promise<boolean> {
  const { rows } = await (await db()).query(`SELECT 1 FROM photo_credit_requests WHERE account_id = $1 AND id::text = $2 AND status <> 'refused'`, [accountId, String(id)]);
  return rows.length > 0;
}
