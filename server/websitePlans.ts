import { revalidatePath } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { PLANS_DEFAULT, type PlansSetting } from "@/components/plans";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";

/* What the website says of the plans, as staff set them in Diwan > Settings > Plans: how many first orders are free and
   the price they start at (components/site/freeOrders.ts), and the prices and limits on the Pricing page (pricingContent.ts) and in the article on what a store costs
   (components/site/blogPlans.ts). While the app is built there is no database, then the ones
   written in the code (as server/websitePrices.ts). When it doesn't answer later: the last ones it gave, so a page drawn in
   that moment doesn't go back to an old price. */
let last = PLANS_DEFAULT;
export async function websitePlans(): Promise<PlansSetting> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return PLANS_DEFAULT;
  try {
    const { readSetting } = await import("./settings");
    return (last = await readSetting("plans"));
  } catch (e) {
    console.error("[website] plans", e);
    return last;
  }
}

/** The website's pages are kept for up to an hour: drawn again now, after staff change the plans. Never stops their save. */
export function redrawPlans() {
  try {
    for (const p of ["/", ...SITE_PAGES.map((x) => x.path)]) {
      revalidatePath(p);
      revalidatePath(enPath(p));
    }
  } catch (e) {
    console.error("[website] refresh after the plans", e);
  }
}
