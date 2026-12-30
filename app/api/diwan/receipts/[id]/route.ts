import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { fileResponse } from "@/server/documents";
import { staffRoute } from "@/server/staff";
import { receiptId } from "@/server/transferReceipts";

export const dynamic = "force-dynamic";

/** The receipt of a merchant's CliQ transfer, for staff only: a picture opens in the browser, a PDF downloads
    (server/documents.ts fileResponse). Only one a request names: a file he never sent with a request is not staff's to see. */
export const GET = staffRoute("billing", async (_req, _staff, ctx) => {
  const id = receiptId(ctx.params.id);
  if (!id) return answer({ result: "none" }, 404);
  const { rows } = await (await db()).query(
    `SELECT data, mime, name FROM transfer_receipts t WHERE public_id = $1
        AND (EXISTS (SELECT 1 FROM plan_requests p WHERE p.receipt_id = t.id) OR EXISTS (SELECT 1 FROM theme_requests h WHERE h.receipt_id = t.id)
          OR EXISTS (SELECT 1 FROM photo_credit_requests c WHERE c.receipt_id = t.id))`,
    [id],
  );
  return fileResponse(rows[0]);
});
