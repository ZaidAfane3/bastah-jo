import { cleanReference } from "@/components/planPay";
import { answer, readJson, tooManyFor } from "@/server/auth";
import { formOk } from "@/server/forms";
import { askTheme, themePayInfo, themeRequestStands, withdrawTheme } from "@/server/themePay";
import { merchantRoute } from "@/server/tickets";
import { receiptId } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

/* Paying for a theme by CliQ (components/themePay.ts, the theme store's checkout), as app/api/plan/pay does for a plan. No
   money moves here and no theme is given: he sends the money from his bank's app and says so, and the theme is his once
   Bastah's staff confirm it (app/api/diwan/theme-requests).
   - GET: ThemePayInfo.
   - POST { theme, price, reference, cliq, receipt, replaces? }: "I've paid". `receipt`: the id app/api/plan/receipt gave;
     "no-receipt" (409): none, or one that was let go. "ok" with the request; 409 with "waiting" (one waits
     already, other than `replaces`: the id of the waiting request this one takes the place of), "decided" (staff answered
     that one meanwhile),
     "price-changed" (with the price now; 0: it is free now), "cliq-changed", "not-open" (Diwan has no CliQ name, or CliQ is
     off), "gone" (not in the theme store any more) or "owned" (his already); "invalid" (400); "slow-down" (429: 10 in an hour).
   - DELETE { id }: takes back the waiting request; "decided" (409) when staff answered it meanwhile. No page calls it any
     more (another request replaces it, as for a plan): it is here for pages opened before that went live, and can go, with
     withdrawTheme, in the first release after it. */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await themePayInfo(me.id)) }));

const isId = (v: unknown): v is string => typeof v === "string" && /^\d{1,18}$/.test(v);

export const POST = merchantRoute(async (req, me) => {
  if (tooManyFor(`theme-pay:${me.id}`, 10, 60)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 1_000);
  const reference = cleanReference(body?.reference);
  const replaces = body?.replaces;
  if (!formOk("themePay", body) || !reference || (replaces !== undefined && !isId(replaces))) return answer({ result: "invalid" }, 400);
  const { theme, price, cliq } = body as { theme: string; price: number; cliq: string };
  const r = await askTheme(me.id, { theme, price, reference, cliq, receipt: receiptId(body?.receipt), replaces });
  return answer(r, r.result === "ok" ? 200 : r.result === "no-store" ? 404 : 409);
  /* the same number sent again after staff refused it is a new request, not the first press's answer */
}, (kept, me) => themeRequestStands(me.id, kept.request?.id));

export const DELETE = merchantRoute(async (req, me) => {
  const id = (await readJson(req, 1_000))?.id;
  if (!isId(id)) return answer({ result: "invalid" }, 400);
  return (await withdrawTheme(me.id, id)) ? answer({ result: "ok" }) : answer({ result: "decided" }, 409);
});
