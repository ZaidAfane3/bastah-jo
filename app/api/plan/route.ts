import { answer } from "@/server/auth";
import { planForMerchant } from "@/server/plans";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The signed-in merchant's own plan (components/plans.ts, server/plans.ts): its name, price and "paid until", the free
   start's orders while he has none, its limits with what he used of them, and which features it has. Read only: he
   pays for one at app/api/plan/pay, and Bastah's staff confirm it or change it themselves (app/api/diwan/shops/[id]/plan). */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await planForMerchant(me.id)) }));
