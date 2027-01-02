import { revalidatePath } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { PLANS_DEFAULT, type PlansSetting } from "@/components/plans";
import { enPath } from "@/components/site/sitePages";

/* What the pricing page says of the plans (/pricing, both languages: its cards and the table that compares them): the
   prices, limits and features staff set in Diwan > Settings > Plans, the same ones the server checks. While the app is built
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

/** The pricing page is kept for up to an hour: drawn again now, after staff change the plans. Never stops their save. */
export function redrawPlans() {
  try {
    revalidatePath("/pricing");
    revalidatePath(enPath("/pricing"));
  } catch (e) {
    console.error("[website] refresh after the plans", e);
  }
}
