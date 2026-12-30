import { answer, readJsonOr, startRunning, tooManyFor, unreadable } from "@/server/auth";
import { BODY_MAX, checkUpload, documentName } from "@/server/documents";
import { db } from "@/server/db";
import { merchantRoute } from "@/server/tickets";
import { keepReceipt, ownReceipt, purgeReceipts, receiptId } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

/* The receipt of a CliQ transfer to Bastah, for a plan or a theme (server/transferReceipts.ts): a picture (JPG, PNG, WebP) or
   a PDF, 5 MB at most, read from its bytes and kept without its hidden data (server/documents.ts checkUpload). Nothing here
   says he paid: his request does, and names this receipt (app/api/plan/pay, app/api/themes/pay). A suspended store may send
   one, as it may pay.
   - POST { name, data (base64) }: "ok" with { receipt: { id, name } }; "invalid" (400: not a file we take); "too-big" (413);
     "too-many-tries" (429); "storage-full" (503). */
export const POST = merchantRoute(async (req, me) => {
  if (tooManyFor(`receipt:${me.id}`, 20, 60)) return answer({ result: "too-many-tries" }, 429);
  /* each file is held in memory whole */
  const done = startRunning(`receipt:${me.id}`, 2);
  if (!done) return answer({ result: "too-many-tries" }, 429);
  try {
    const read = await readJsonOr(req, BODY_MAX);
    if (!("body" in read)) return unreadable(read.why);
    const file = checkUpload(read.body.data);
    if (!file) return answer({ result: "invalid" }, 400);
    await purgeReceipts();
    const kept = await keepReceipt(me.id, documentName(read.body.name), file);
    return kept === "storage-full" ? answer({ result: kept }, 503) : answer({ result: "ok", receipt: kept });
  } finally {
    done();
  }
  /* the same file sent again after its receipt was let go is a new one */
}, async (kept, me) => {
  const id = receiptId(kept.receipt?.id);
  return !!id && (await ownReceipt(me.id, id, await db())) !== null;
});
