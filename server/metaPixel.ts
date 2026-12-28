import { pixelIdOf } from "@/components/metaPixel";
import { db } from "./db";
import { planHas, planOf } from "./plans";

/* The store's Meta Pixel ID (shops.meta_pixel): only its digits are ever kept. The public store gets it from
   server/publicStore.ts, and only while the plan has it. */

export async function pixelOf(accountId: string): Promise<string> {
  const { rows } = await (await db()).query(`SELECT meta_pixel FROM shops WHERE account_id = $1`, [accountId]);
  return pixelIdOf(rows[0]?.meta_pixel) ?? "";
}

/** Keeps the ID, or takes it away (""). Taking it away is never refused: the plan is asked only for a new one. */
export async function savePixel(accountId: string, id: unknown): Promise<{ result: "ok"; changed: boolean } | { result: "invalid" } | { result: "plan" }> {
  if (id !== "" && !pixelIdOf(id)) return { result: "invalid" };
  if (id !== "" && !planHas(await planOf(accountId), "metaPixel")) return { result: "plan" };
  const { rowCount } = await (await db()).query(`UPDATE shops SET meta_pixel = $2 WHERE account_id = $1 AND meta_pixel <> $2`, [accountId, id]);
  return { result: "ok", changed: !!rowCount };
}
