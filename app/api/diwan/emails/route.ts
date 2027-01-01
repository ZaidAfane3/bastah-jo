import { answer } from "@/server/auth";
import { emailsOfStore, storesWithEmails, STORES_PAGE, type EmailsShown } from "@/server/emailTrouble";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** Diwan > Emails (server/emailTrouble.ts), to read only. GET: the stores with an email waiting or failed (?show= failed,
    waiting or all; ?page=), with the counts of all stores. ?shop=<id>: that store's own list ("none": no such store). */
export const GET = staffRoute("shops.read", async (req) => {
  const sp = req.nextUrl.searchParams;
  const shop = sp.get("shop");
  if (shop !== null) {
    const one = /^\d{1,18}$/.test(shop) ? await emailsOfStore(shop) : null;
    return one ? answer({ result: "ok", ...one }) : answer({ result: "none" }, 404);
  }
  const asked = sp.get("show");
  const show: EmailsShown = asked === "failed" || asked === "waiting" ? asked : "all";
  const page = /^[1-9]\d{0,3}$/.test(sp.get("page") ?? "") ? Number(sp.get("page")) : 1;
  const r = await storesWithEmails(show, page);
  return answer({ result: "ok", ...r, next: page * STORES_PAGE < r.stores ? `page=${page + 1}` : null });
});
