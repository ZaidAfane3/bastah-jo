import { revalidatePath } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";
import type { ThemePrices } from "@/components/site/themeCards";
import { THEME_PRICES } from "@/components/themePrices";

/* What the website's pages say each theme costs (/solutions/themes and /industries/<slug>, both languages): the price the
   theme store charges now, which staff change in Diwan > Themes. A theme that is not in the store has no price. While the
   app is built there is no database, and it may not answer: then the prices written in the code, the ones the list starts
   with (as server/catalog.ts livePrice). */
export async function websitePrices(): Promise<ThemePrices> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return THEME_PRICES;
  try {
    const { db } = await import("./db");
    const { rows } = await (await db()).query<{ id: string; status: string; price: number }>(`SELECT id, status, price::float AS price FROM catalog_themes`);
    const listed = new Set(rows.map((r) => r.id));
    return {
      ...Object.fromEntries(Object.entries(THEME_PRICES).filter(([id]) => !listed.has(id))),
      ...Object.fromEntries(rows.filter((r) => r.status === "live").map((r) => [r.id, r.price])),
    };
  } catch (e) {
    console.error("[website] theme prices", e);
    return THEME_PRICES;
  }
}

/** The pages above are kept for up to an hour: drawn again now, after staff change a theme's price or take it in or out of
    the store. Never stops the save that asked. */
export function redrawPrices() {
  try {
    for (const { path } of SITE_PAGES) {
      if (path !== "/solutions/themes" && !path.startsWith("/industries/")) continue;
      revalidatePath(path);
      revalidatePath(enPath(path));
    }
  } catch (e) {
    console.error("[website] refresh after a theme's price", e);
  }
}
