import { answer } from "@/server/auth";
import { fileResponse } from "@/server/documents";
import { merchantRoute } from "@/server/tickets";
import { ownReceiptFile, receiptId } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

/** The transfer receipt the signed-in merchant uploaded, from its payment's details (components/BastahPayments.tsx): a
    picture opens in the browser, a PDF downloads. "none" (404): another store's receipt, one let go, or no such code, said
    the same way. Staff have their own address (app/api/diwan/receipts). */
export const GET = merchantRoute(async (_req, me, ctx) => {
  const id = receiptId(ctx.params.id);
  return id ? fileResponse(await ownReceiptFile(me.id, id)) : answer({ result: "none" }, 404);
});
