import type { AcceptedPayment } from "@/components/paidToBastah";
import { answer, readJson } from "@/server/auth";
import { accepted, acceptedOf } from "@/server/bastahPayments";
import { formOk } from "@/server/forms";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The pop-up that tells a merchant his CliQ transfer was confirmed, or refused (components/PaymentAccepted.tsx).
   - GET: { accepted: AcceptedPayment | null }: the oldest one he was not told of.
   - POST { kind, id }: it shows, so it never shows again on any device. "none" (404): not an answered transfer of his. */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", accepted: await acceptedOf(me.id) }));

export const POST = merchantRoute(async (req, me) => {
  const body = await readJson(req, 500);
  if (!formOk("paymentTold", body)) return answer({ result: "invalid" }, 400);
  const { kind, id } = body as { kind: AcceptedPayment["kind"]; id: string };
  return (await accepted(me.id, kind, id)) ? answer({ result: "ok" }) : answer({ result: "none" }, 404);
});
