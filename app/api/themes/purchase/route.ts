import type { NextRequest } from "next/server";
import { FREE_THEME_IDS } from "@/components/platformDefaults";
import { answer, currentAccount, guarded, otherAccount, readJson, sameOrigin, signedOut, tooMany } from "@/server/auth";
import { livePrice } from "@/server/catalog";
import { db } from "@/server/db";
import { logMerchant } from "@/server/merchantLog";

export const dynamic = "force-dynamic";

/* A free theme the merchant takes from the theme store: { themeId, price }. Only a theme live in the store can be taken, and
   the price is the store's list on the server (catalog_themes, run from Diwan; server/catalog.ts livePrice), never the
   page's: a theme that costs something is never given here, whatever the page sends (409 "pay-first"). It is paid for by
   CliQ and is his once staff confirm the transfer (app/api/themes/pay, app/api/diwan/theme-requests). The free themes every
   store has (components/platformDefaults.ts FREE_THEME_IDS) cost nothing. One record per shop and theme: taking it again
   changes nothing.
   `price` is the price the page showed him: when staff changed it in Diwan meanwhile (or the page still had the list from
   before, kept up to a minute), nothing is recorded and the answer is 409 "price-changed" with the price now, so the
   checkout shows it and he decides again.
   The page names the account it is for (server/auth.ts ACCOUNT_HEADER): when the browser's session is now another
   account's (signed in from another tab), the theme is refused with 409 "other-account" rather than recorded on it.
   Answers "ok", "invalid" (not a theme in the store), "price-changed", "pay-first". */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "theme-purchase", 60, 60)) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  const body = await readJson(req, 1_000);
  const themeId = body?.themeId;
  const listed = await livePrice(themeId);
  if (listed === null) return answer({ result: "invalid" }, 400);
  const price = (FREE_THEME_IDS as readonly unknown[]).includes(themeId) ? 0 : listed;
  /* prices are in JOD with 3 decimals (fils): anything under half a fils apart is the same price */
  const shown = body?.price;
  if (shown !== undefined && shown !== null && (typeof shown !== "number" || !Number.isFinite(shown) || Math.abs(shown - price) >= 0.0005)) return answer({ result: "price-changed", price }, 409);
  if (price > 0) return answer({ result: "pay-first" }, 409);
  const taken = await (await db()).query(`INSERT INTO theme_purchases (account_id, theme_id, price) VALUES ($1, $2, 0) ON CONFLICT (account_id, theme_id) DO NOTHING`, [a.id, themeId]);
  if (taken.rowCount) logMerchant(a.id, "theme.bought", { theme: String(themeId), price });
  return answer({ result: "ok" });
});
