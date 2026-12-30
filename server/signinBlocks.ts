import type { QueryResultRow } from "pg";
import { clearFailures, freeAddress, signInBlocks, type SignInBlock } from "./auth";
import { blind } from "./crypto";
import { db } from "./db";

/* Diwan > Blocked sign-ins (app/api/diwan/signins): who must wait to sign in because of wrong passwords, and letting them
   try again at once. The counts are the sign-in's own (server/auth.ts signInTries, addressTry), in memory: a restart lifts
   them all. A password is still checked as always; only the wait ends. Wrong 2-step codes are not here: those locks end by
   themselves (server/emailVerify.ts). */

export type BlockedAccount = { type: "shop" | "staff"; id: string; name: string; owner: string; places: number; held: boolean; until: number };
export type BlockedAddress = { id: string; shown: string; diwan: boolean };

/** An address as Diwan shows it: its first half, enough to tell two apart */
export function partOfAddress(ip: string): string {
  if (ip.includes(":")) return `${ip.split(":").filter(Boolean).slice(0, 2).join(":")}:…`;
  const p = ip.split(".");
  return p.length === 4 ? `${p[0]}.${p[1]}.…` : "…";
}
const addressId = (kind: string, ip: string) => blind(`signin-address:${kind}:${ip}`);

type Found = BlockedAccount & { block: SignInBlock };
/* each waiting account with its store's or member's name; those of an email or mobile nobody has are only counted */
async function accountsOf(blocks: SignInBlock[]): Promise<{ found: Found[]; unknown: number }> {
  const pool = await db();
  const of = (kind: SignInBlock["kind"]) => blocks.filter((b) => b.kind === kind && b.who).map((b) => b.who as string);
  const [shops, staff] = await Promise.all([
    pool.query(`SELECT a.id, a.name AS owner, COALESCE(s.name, '') AS name FROM accounts a LEFT JOIN shops s ON s.account_id = a.id WHERE a.id = ANY($1::bigint[])`, [of("login")]),
    pool.query(`SELECT id, email_hash, name FROM staff WHERE active AND email_hash = ANY($1::text[])`, [of("diwan-login")]),
  ]);
  const byShop = new Map(shops.rows.map((r: QueryResultRow) => [String(r.id), r]));
  const byStaff = new Map(staff.rows.map((r: QueryResultRow) => [String(r.email_hash), r]));
  const found: Found[] = [];
  let unknown = 0;
  for (const block of blocks) {
    const r = block.who ? (block.kind === "login" ? byShop : byStaff).get(block.who) : undefined;
    if (!r) unknown++;
    else found.push({ type: block.kind === "login" ? "shop" : "staff", id: String(r.id), name: String(r.name ?? ""), owner: String(r.owner ?? ""), places: block.from.length + block.browsers, held: block.held, until: block.until, block });
  }
  return { found: found.sort((a, b) => b.until - a.until), unknown };
}

export async function blockedSignIns(): Promise<{ accounts: BlockedAccount[]; unknown: number; addresses: BlockedAddress[] }> {
  const b = signInBlocks();
  const { found, unknown } = await accountsOf(b.accounts);
  return { accounts: found.map(({ block: _, ...x }) => x), unknown, addresses: b.addresses.map((a) => ({ id: addressId(a.kind, a.ip), shown: partOfAddress(a.ip), diwan: a.kind === "diwan-login" })) };
}

export type Lifted = { target: { type: "shop" | "staff"; id: string } | null; name: string; places: number };

/** Lifts one block: `before` (its line in the log) is saved first, so none is lifted without one. Null when it doesn't wait
    any more. An account's own addresses may try again too: lifted alone, it would still wait there. */
export async function liftBlock(type: "shop" | "staff" | "address", id: string, before: (l: Lifted) => Promise<void>): Promise<Lifted | null> {
  const b = signInBlocks();
  if (type === "address") {
    const a = b.addresses.find((x) => addressId(x.kind, x.ip) === id);
    if (!a) return null;
    const lifted: Lifted = { target: null, name: "", places: 1 };
    await before(lifted);
    freeAddress(a.kind, a.ip);
    return lifted;
  }
  const x = (await accountsOf(b.accounts)).found.find((f) => f.type === type && f.id === id);
  if (!x) return null;
  const lifted: Lifted = { target: { type, id }, name: x.name || x.owner, places: x.places };
  await before(lifted);
  clearFailures(x.block.key);
  for (const ip of x.block.from) freeAddress(x.block.kind, ip);
  return lifted;
}
