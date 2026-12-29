import { THEME_NAMES } from "@/components/themeNames";
import type { Reader } from "./settings";

/** A theme's name in both languages: the one in Diwan's theme list, else the code's own; one it has in one language only
    is used for both, and a theme known to neither goes by its code name */
export async function themeNames(q: Reader, id: string): Promise<{ en: string; ar: string }> {
  const { rows } = await q.query(`SELECT name FROM catalog_themes WHERE id = $1`, [id]);
  const listed = (rows[0]?.name ?? {}) as { en?: string; ar?: string };
  const code = THEME_NAMES[id];
  const [en, ar] = [listed.en || code?.en, listed.ar || code?.ar];
  return { en: en || ar || id, ar: ar || en || id };
}
