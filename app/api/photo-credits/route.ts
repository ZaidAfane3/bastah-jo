import { cleanReference } from "@/components/planPay";
import { answer, readJson, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { formOk } from "@/server/forms";
import { creditLines } from "@/server/photoCredits";
import { askCredits, creditRequestStands, photoCreditsInfo } from "@/server/photoCreditPay";
import { merchantRoute } from "@/server/tickets";
import { receiptId } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

const isId = (v: unknown): v is string => typeof v === "string" && /^\d{1,18}$/.test(v);

/* «رصيد الصور» / "Photo credits" of his own store (components/photoCredits.ts, /settings/photo-credits). No money moves here and
   no credit is added: he sends the money from his bank's app and says so, and the credits are his once Bastah's staff
   confirm it (app/api/diwan/photo-credit-requests).
   - GET: PhotoCreditsInfo. With ?before=<id>: only the older lines of his record, { history, next }.
   - POST { credits, price, reference, cliq, receipt, replaces? }: "I've paid", as app/api/themes/pay. "ok" with the request;
     409 with "waiting", "decided", "price-changed" (with the price now), "pack-gone" (that pack is not sold any more),
     "cliq-changed", "not-open", "no-receipt" or "off" («حسّن الصورة» is off); "invalid" (400); "slow-down" (429: 10 in an hour). */
export const GET = merchantRoute(async (req, me) => {
  const before = req.nextUrl.searchParams.get("before");
  if (before !== null) return isId(before) ? answer({ result: "ok", ...(await creditLines(me.id, await db(), before)) }) : answer({ result: "invalid" }, 400);
  return answer({ result: "ok", ...(await photoCreditsInfo(me.id)) });
});

export const POST = merchantRoute(async (req, me) => {
  if (tooManyFor(`photo-credits:${me.id}`, 10, 60)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 1_000);
  const reference = cleanReference(body?.reference);
  const replaces = body?.replaces;
  if (!formOk("creditsPay", body) || !reference || (replaces !== undefined && !isId(replaces))) return answer({ result: "invalid" }, 400);
  const { credits, price, cliq } = body as { credits: number; price: number; cliq: string };
  const r = await askCredits(me.id, { credits, price, reference, cliq, receipt: receiptId(body?.receipt), replaces });
  return answer(r, r.result === "ok" ? 200 : r.result === "no-store" ? 404 : 409);
  /* the same number sent again after staff refused it is a new request, not the first press's answer */
}, (kept, me) => creditRequestStands(me.id, kept.request?.id));
