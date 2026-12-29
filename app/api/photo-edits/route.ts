import { cleanLine } from "@/components/safe";
import { isPhotoStyle } from "@/components/photoAi";
import { answer, readJson, tooManyFor } from "@/server/auth";
import { askPhoto, photoAiInfo, photoEdit } from "@/server/photoAi";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* «حسّن الصورة» / "Improve photo" in the product editor (components/ImprovePhoto.tsx, server/photoAi.ts).
   - GET: PhotoAiInfo (components/photoAi.ts): whether it is on, his photos this month and the one waiting for him.
   - POST { photo, style, accept?, productId?, product? }: "Make the photo". Answers at once with { result: "ok", edit }: the photo is
     made after that, and the page asks /api/photo-edits/<id> until it is there. 409 "busy" with the one being made
     already, "accept" (he has not accepted PHOTO_ACCEPT yet: `accept` true does), "limit" (his month's photos are used
     up), "full" (Bastah's are) or "off"; 400 "invalid" (not a photo of his own store); 429 "slow-down" (20 in 10 minutes:
     one that failed is not counted, so this is what stops a page that keeps asking). */
export const GET = merchantRoute(async (_req, me) => answer({ result: "ok", ...(await photoAiInfo(me.id)) }));

export const POST = merchantRoute(
  async (req, me) => {
    if (tooManyFor(`photo-edit:${me.id}`, 20, 10)) return answer({ result: "slow-down" }, 429);
    const b = await readJson(req, 4_000);
    if (typeof b?.photo !== "string" || !isPhotoStyle(b.style)) return answer({ result: "invalid" }, 400);
    const id = typeof b.productId === "string" || typeof b.productId === "number" ? cleanLine(String(b.productId), 40) : "";
    const { done: _made, ...r } = await askPhoto(me.id, { photo: b.photo, style: b.style, accept: b.accept === true, product: { id: id || null, name: typeof b.product === "string" ? cleanLine(b.product, 200) : "" } });
    return answer(r, r.result === "ok" ? 200 : r.result === "invalid" ? 400 : 409);
    /* the same press again after its photo failed makes a new one */
  },
  async (kept, me) => {
    const e = await photoEdit(me.id, String(kept.edit?.id ?? "0"));
    return !!e && e.status !== "failed";
  },
);
