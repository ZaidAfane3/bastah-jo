import { answer } from "@/server/auth";
import { dropPhoto, photoEdit, usePhoto } from "@/server/photoAi";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* One new photo of his own (app/api/photo-edits).
   - GET: { result: "ok", edit }: the page asks while its status is "running".
   - POST: "Use". { result: "ok", url }: the address of the new file, for the product; asked again, the same one. 409 "gone",
     or why his store can't keep it ("full", "day", as an upload: app/api/media); 503 "space".
   - DELETE: "Cancel": it isn't offered again.
   Another store's is 404, as one that was never there. */
const idOf = (v: string | undefined) => (/^\d{1,18}$/.test(v ?? "") ? v! : null);

export const GET = merchantRoute(async (_req, me, { params }) => {
  const id = idOf(params.id);
  const edit = id && (await photoEdit(me.id, id));
  return edit ? answer({ result: "ok", edit }) : answer({ result: "none" }, 404);
});

export const POST = merchantRoute(async (_req, me, { params }) => {
  const id = idOf(params.id);
  if (!id || !(await photoEdit(me.id, id))) return answer({ result: "none" }, 404);
  const r = await usePhoto(me.id, id);
  return answer(r, r.result === "ok" ? 200 : r.result === "space" ? 503 : 409);
});

export const DELETE = merchantRoute(async (_req, me, { params }) => {
  const id = idOf(params.id);
  if (!id || !(await photoEdit(me.id, id))) return answer({ result: "none" }, 404);
  await dropPhoto(me.id, id);
  return answer({ result: "ok" });
});
