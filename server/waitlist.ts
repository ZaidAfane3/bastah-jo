import { langOr } from "@/components/langs";
import { CONTACT_HUMAN_MS, SEARCH_BOX_MAX, WAITLIST_LIMITS } from "@/components/limits";
import { isJordanMobile, savedMobile } from "@/components/phone";
import { cleanLine } from "@/components/safe";
import { visitorEmail } from "@/components/safeOrder";
import { emailKey, open, seal } from "./crypto";
import { db } from "./db";
import { readSetting } from "./settings";

/* The waitlist (owner, 1 Jan 2027: "allow them to add their email so we can see who is interested and we can tell them
   when we're live"). While Diwan's Waitlist mode is on (platform setting waitlist) nobody can open an account: the sign-up
   page's "Create account" tab asks for a name, an email, a mobile if they like, and what they sell
   (components/WaitlistForm.tsx, POST /api/waitlist), and Diwan > Waitlist lists them (GET /api/diwan/waitlist). The
   private values are sealed (server/encryptData.ts); the same email joining again updates its row, so nobody is listed
   twice and a visitor can't learn whether an email is already there (the answer is the same). */

export type WaitlistEntry = { name: string; email: string; phone: string; sells: string; lang: "ar" | "en" };
export type WaitlistRow = WaitlistEntry & { id: string; joinedAt: string; updatedAt: string; toldAt: string | null };

/** Whether Waitlist mode is on: new accounts are refused while it is */
export async function waitlistOn(): Promise<boolean> {
  return (await readSetting("waitlist")).on;
}

/** What a visitor sent, read and cleaned: the entry, the boxes to correct, or "trap" (a script filled the hidden box, or
    sent the form sooner than a person could: it is answered as if it joined) */
export function readWaitlistEntry(body: Record<string, unknown>): { entry: WaitlistEntry } | { bad: string[] } | "trap" {
  const name = cleanLine(body.name, WAITLIST_LIMITS.name);
  const email = visitorEmail(typeof body.email === "string" ? body.email.slice(0, WAITLIST_LIMITS.email) : body.email);
  const sells = cleanLine(body.sells, WAITLIST_LIMITS.sells);
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = rawPhone && isJordanMobile(rawPhone) ? savedMobile(rawPhone) : "";
  const bad = [
    ...(name.length >= 2 ? [] : ["name"]),
    ...(email ? [] : ["email"]),
    ...(rawPhone && !phone ? ["phone"] : []),
    ...(sells.length >= 2 ? [] : ["sells"]),
  ];
  if (bad.length) return { bad };
  const took = Number(body.took);
  if ((typeof body.website === "string" && body.website.trim()) || !(took >= CONTACT_HUMAN_MS)) return "trap";
  return { entry: { name, email, phone, sells, lang: langOr(body.lang) } };
}

/** Puts them on the list; the same email again updates what it said (and keeps when it first joined) */
/** Keeps the visitor, once per email: an email already on the list gets its row updated with what was sent now.
    `already`: the email was on the list before this (the form says so). */
export async function joinWaitlist(e: WaitlistEntry): Promise<{ already: boolean }> {
  const { rows } = await (await db()).query(
    `INSERT INTO waitlist (email_hash, email, name, phone, sells, lang) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (email_hash) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, phone = EXCLUDED.phone,
       sells = EXCLUDED.sells, lang = EXCLUDED.lang, updated_at = now()
     RETURNING (xmax <> 0) AS already`,
    [emailKey(e.email), seal(e.email), seal(e.name), seal(e.phone), seal(e.sells), e.lang],
  );
  return { already: rows[0]?.already === true };
}

const row = (r: Record<string, unknown>): WaitlistRow => ({
  id: String(r.id),
  name: open(String(r.name ?? "")),
  email: open(String(r.email ?? "")),
  phone: open(String(r.phone ?? "")),
  sells: open(String(r.sells ?? "")),
  lang: langOr(r.lang),
  joinedAt: new Date(r.created_at as string).toISOString(),
  updatedAt: new Date(r.updated_at as string).toISOString(),
  toldAt: r.told_at ? new Date(r.told_at as string).toISOString() : null,
});

/** The list for Diwan, newest first. The values are sealed, so the search (name, email, mobile, what they sell) runs here,
    on the opened rows: the list is small before the launch. `told`: "yes" / "no" for those marked as told or not. */
export async function listWaitlist(sp: URLSearchParams): Promise<{ rows: WaitlistRow[]; total: number; told: number }> {
  const { rows } = await (await db()).query(`SELECT * FROM waitlist ORDER BY created_at DESC, id DESC LIMIT 20000`);
  const all = rows.map(row);
  const q = (sp.get("q") ?? "").trim().toLowerCase().slice(0, SEARCH_BOX_MAX);
  const told = sp.get("told");
  const shown = all.filter(
    (r) =>
      (!q || [r.name, r.email, r.phone, r.sells].some((v) => v.toLowerCase().includes(q))) &&
      (told === "yes" ? !!r.toldAt : told === "no" ? !r.toldAt : true),
  );
  return { rows: shown, total: all.length, told: all.filter((r) => r.toldAt).length };
}

/** Marks one as told that Bastah is open (or not, `told` false); false when there is no such row */
export async function markTold(id: string, told: boolean): Promise<boolean> {
  if (!/^\d{1,18}$/.test(id)) return false;
  const r = await (await db()).query(`UPDATE waitlist SET told_at = ${told ? "now()" : "NULL"} WHERE id = $1`, [id]);
  return (r.rowCount ?? 0) > 0;
}

/** Takes one off the list for good (someone asked to be removed); false when there is no such row */
export async function removeFromWaitlist(id: string): Promise<boolean> {
  if (!/^\d{1,18}$/.test(id)) return false;
  const r = await (await db()).query(`DELETE FROM waitlist WHERE id = $1`, [id]);
  return (r.rowCount ?? 0) > 0;
}
