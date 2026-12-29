import { gaIdOf, type GaSaved } from "@/components/googleAnalytics";
import { db } from "./db";
import { planHas, planOf } from "./plans";
import { readSetting } from "./settings";

/* The store's Google Analytics (shops.ga_id, shops.ga_on): only its Measurement ID is ever kept, and whether he turned it
   on. The public store gets the ID from server/publicStore.ts, and only while it is on, his plan has it and Diwan's switch
   (google_analytics) is on. */

export async function analyticsOf(accountId: string): Promise<GaSaved> {
  const { rows } = await (await db()).query(`SELECT ga_id, ga_on FROM shops WHERE account_id = $1`, [accountId]);
  const id = gaIdOf(rows[0]?.ga_id) ?? "";
  return { id, on: !!id && rows[0]?.ga_on === true };
}

/** `did`: what changed, for his record (server/merchantLog.ts) */
export type GaSave = { result: "ok"; did: "on" | "off" | "id" | null; saved: GaSaved } | { result: "invalid" } | { result: "plan" } | { result: "off" };

/** Keeps his ID and whether it is on. Turning it off or taking it away ("") is never refused: the plan and Diwan's switch
    are asked only for one that is to work. */
export async function saveAnalytics(accountId: string, given: { id?: unknown; on?: unknown }): Promise<GaSave> {
  const id = given.id === "" ? "" : gaIdOf(given.id);
  if (id === null || typeof given.on !== "boolean") return { result: "invalid" };
  const saved: GaSaved = { id, on: !!id && given.on };
  if (saved.on) {
    if (!planHas(await planOf(accountId), "googleAnalytics")) return { result: "plan" };
    if (!(await readSetting("google_analytics")).on) return { result: "off" };
  }
  const { rows } = await (await db()).query(
    `WITH was AS (SELECT account_id, ga_id, ga_on FROM shops WHERE account_id = $1 FOR UPDATE)
     UPDATE shops s SET ga_id = $2, ga_on = $3 FROM was WHERE s.account_id = was.account_id AND (was.ga_id, was.ga_on) IS DISTINCT FROM ($2, $3) RETURNING was.ga_id, was.ga_on`,
    [accountId, saved.id, saved.on],
  );
  const was = rows[0];
  const did = !was ? null : saved.on !== (was.ga_on === true) ? (saved.on ? "on" : "off") : saved.id !== (was.ga_id ?? "") ? "id" : null;
  return { result: "ok", did, saved };
}
