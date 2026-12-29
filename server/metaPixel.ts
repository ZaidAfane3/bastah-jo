import { pixelIdOf } from "@/components/metaPixel";
import { db } from "./db";
import { planHas, planOf } from "./plans";
import { readSetting } from "./settings";

/* The store's Meta Pixel (shops.meta_pixel, only its digits are ever kept; shops.meta_pixel_on, his own switch). The public
   store gets it from server/publicStore.ts, and only while it is on, his plan has it and Diwan has it on for everyone
   (platform setting meta_pixel). */

export type SavedPixel = { id: string; on: boolean };
export async function pixelOf(accountId: string): Promise<SavedPixel> {
  const { rows } = await (await db()).query(`SELECT meta_pixel, meta_pixel_on FROM shops WHERE account_id = $1`, [accountId]);
  return { id: pixelIdOf(rows[0]?.meta_pixel) ?? "", on: rows[0]?.meta_pixel_on !== false };
}

/** Whether Diwan has Meta Pixel on. If that can't be read, it is off: nothing goes to Meta on a guess. */
export const pixelOnForAll = (): Promise<boolean> =>
  readSetting("meta_pixel").then(
    (s) => s.on,
    (e) => (console.error("[meta pixel]", e), false),
  );

/** Keeps the ID, or takes it away (""). Taking it away is never refused: the plan is asked only for a new one. */
export async function savePixel(accountId: string, id: unknown): Promise<{ result: "ok"; changed: boolean } | { result: "invalid" } | { result: "plan" }> {
  if (id !== "" && !pixelIdOf(id)) return { result: "invalid" };
  if (id !== "" && !planHas(await planOf(accountId), "metaPixel")) return { result: "plan" };
  /* the first ID starts on; another one leaves his switch as it is */
  const { rowCount } = await (await db()).query(`UPDATE shops SET meta_pixel = $2, meta_pixel_on = meta_pixel_on OR meta_pixel = '' OR $2 = '' WHERE account_id = $1 AND meta_pixel <> $2`, [accountId, id]);
  return { result: "ok", changed: !!rowCount };
}

/** His own switch: off, the ID stays and nothing goes to Meta. Turning it off is never refused. */
export async function switchPixel(accountId: string, on: boolean): Promise<{ result: "ok"; changed: boolean } | { result: "plan" }> {
  if (on && !planHas(await planOf(accountId), "metaPixel")) return { result: "plan" };
  const { rowCount } = await (await db()).query(`UPDATE shops SET meta_pixel_on = $2 WHERE account_id = $1 AND meta_pixel <> '' AND meta_pixel_on <> $2`, [accountId, on]);
  return { result: "ok", changed: !!rowCount };
}
