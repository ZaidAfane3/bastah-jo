import { answer } from "@/server/auth";
import { paymentsOf } from "@/server/bastahPayments";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/** The signed-in merchant's own payments to Bastah (components/paidToBastah.ts PaymentsAnswer), for /settings/payments */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await paymentsOf(me.id)) }));
