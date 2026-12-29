import { FREE_THEME_IDS } from "@/components/platformDefaults";
import { PLAN_CLIQ_DEFAULT, type PlanCliq } from "@/components/planPay";
import { samePrice, type ThemePayInfo, type ThemeRequest } from "@/components/themePay";
import { livePrice } from "./catalog";
import { plainText } from "./crypto";
import { db } from "./db";
import { readSetting, type Reader } from "./settings";
import { storeNumberText } from "./storeNumber";
import { inTransaction } from "./tickets";

/* The merchant's side of paying for a theme by CliQ (components/themePay.ts): what the checkout shows, the request he sends
   once he paid, and taking it back while it waits. Staff confirm or refuse it (app/api/diwan/theme-requests), and only
   then is the theme his (theme_purchases). As server/planPay.ts for a plan. */

/** Where a theme's price goes; empty: paying is not open (no CliQ name in Diwan, or CliQ is switched off there) */
async function cliqOf(q: Reader): Promise<PlanCliq> {
  /* one after the other: `q` may be one connection, inside a transaction */
  const cliq = await readSetting("plan_cliq", q);
  const methods = await readSetting("payment_methods", q);
  return cliq && methods.cliq.on ? cliq : PLAN_CLIQ_DEFAULT;
}

/** The store's row, held until the transaction ends: a request is never sent, taken back or answered at the same moment as
    another (Diwan's answer locks the same row). False: no store. */
const holdShop = async (accountId: string, q: Reader): Promise<boolean> => (await q.query(`SELECT 1 FROM shops WHERE account_id = $1 FOR UPDATE`, [accountId])).rows.length > 0;

/** His last request (ThemePayInfo `request`). A refused one is over once he has the theme; a received one is told for 2 days. */
async function requestOf(accountId: string, q: Reader): Promise<ThemeRequest | null> {
  const { rows } = await q.query(
    `SELECT id, theme_id, amount, reference, status, reason, created_at,
            CASE status WHEN 'refused' THEN EXISTS (SELECT 1 FROM theme_purchases tp WHERE tp.account_id = r.account_id AND tp.theme_id = r.theme_id)
                        WHEN 'received' THEN decided_at < now() - interval '2 days' ELSE false END AS over
     FROM theme_requests r WHERE account_id = $1 ORDER BY id DESC LIMIT 1`,
    [accountId],
  );
  const r = rows[0];
  if (!r || r.over) return null;
  return { id: String(r.id), theme: String(r.theme_id), amount: Number(r.amount), reference: String(r.reference), sentAt: new Date(r.created_at as string).toISOString(), status: r.status as ThemeRequest["status"], reason: String(r.reason ?? "") };
}

export async function themePayInfo(accountId: string): Promise<ThemePayInfo> {
  const on = await db();
  const [cliq, shop, request] = await Promise.all([cliqOf(on), on.query(`SELECT store_number FROM shops WHERE account_id = $1`, [accountId]), requestOf(accountId, on)]);
  return { cliq, storeNumber: storeNumberText(shop.rows[0]?.store_number), request };
}

export type ThemeAsked =
  | { result: "ok"; request: ThemeRequest }
  | { result: "waiting" | "not-open" | "no-store" | "cliq-changed" | "gone" | "owned" }
  | { result: "price-changed"; price: number };

/** "I've paid": `theme` at `price` to `cliq`, as the checkout showed them, with the transfer's number. One waits at a time,
    whichever theme it is for. The price is the theme store's (server/catalog.ts livePrice), never the page's. */
export const askTheme = (accountId: string, ask: { theme: string; price: number; reference: string; cliq: string }): Promise<ThemeAsked> =>
  inTransaction(async (c): Promise<ThemeAsked> => {
    if (!(await holdShop(accountId, c))) return { result: "no-store" };
    const { cliq } = await cliqOf(c);
    if (!cliq) return { result: "not-open" };
    if ((await requestOf(accountId, c))?.status === "waiting") return { result: "waiting" };
    if ((await c.query(`SELECT 1 FROM theme_purchases WHERE account_id = $1 AND theme_id = $2`, [accountId, ask.theme])).rows.length) return { result: "owned" };
    if (ask.cliq !== cliq) return { result: "cliq-changed" };
    const listed = await livePrice(ask.theme, c);
    if (listed === null) return { result: "gone" };
    const price = (FREE_THEME_IDS as readonly string[]).includes(ask.theme) ? 0 : listed;
    /* a theme made free meanwhile is told by its price too: it is taken, not paid for */
    if (!(price > 0) || !samePrice(ask.price, price)) return { result: "price-changed", price };
    await c.query(`INSERT INTO theme_requests (account_id, theme_id, amount, reference) VALUES ($1, $2, $3, $4)`, [accountId, ask.theme, price, plainText(ask.reference)]);
    const request = await requestOf(accountId, c);
    if (!request) throw new Error("the theme request just saved can't be read");
    return { result: "ok", request };
  });

/** Whether the request a kept answer names still stands (server/onceKey.ts): refused or withdrawn since, the same number sent
    again is a new request */
export async function themeRequestStands(accountId: string, id: unknown): Promise<boolean> {
  const { rows } = await (await db()).query(`SELECT 1 FROM theme_requests WHERE account_id = $1 AND id::text = $2 AND status <> 'refused'`, [accountId, String(id)]);
  return rows.length > 0;
}

/** Takes back his request while it waits. False: staff answered it meanwhile. One already gone is what he asked for. */
export const withdrawTheme = (accountId: string, id: string): Promise<boolean> =>
  inTransaction(async (c) => {
    await holdShop(accountId, c);
    const { rows } = await c.query(`DELETE FROM theme_requests WHERE account_id = $1 AND id = $2 AND status = 'waiting' RETURNING id`, [accountId, id]);
    if (rows.length) return true;
    return !(await c.query(`SELECT 1 FROM theme_requests WHERE account_id = $1 AND id = $2`, [accountId, id])).rows.length;
  });
