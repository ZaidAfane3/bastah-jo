import { revalidatePath } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { PLANS_DEFAULT, type PlansSetting } from "@/components/plans";
import { enPath } from "@/components/site/sitePages";

/* What the website says of the plans (the article on what a store costs, both languages): the prices, limits and free
   orders staff set in Diwan > Settings > Plans, the same ones the server checks. While the app is built
   there is no database, and it may not answer: then the ones written in the code (as server/websitePrices.ts). */
export async function websitePlans(): Promise<PlansSetting> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return PLANS_DEFAULT;
  try {
    const { readSetting } = await import("./settings");
    return await readSetting("plans");
  } catch (e) {
    console.error("[website] plans", e);
    return PLANS_DEFAULT;
  }
}

/** The pages that say them */
const PAGES = ["/blog/online-store-cost-jordan"];

/** They are kept for up to an hour: drawn again now, after staff change the plans. Never stops their save. */
export function redrawPlans() {
  try {
    for (const p of PAGES) {
      revalidatePath(p);
      revalidatePath(enPath(p));
    }
  } catch (e) {
    console.error("[website] refresh after the plans", e);
  }
}
