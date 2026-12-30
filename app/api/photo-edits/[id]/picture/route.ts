import { answer } from "@/server/auth";
import { sendPhoto } from "@/server/photoAi";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/** The new photo itself, before it is used: only for the store it was made for, never on a public address */
export const GET = merchantRoute(async (_req, me, { params }) => (/^\d{1,18}$/.test(params.id ?? "") ? sendPhoto(params.id, me.id, "result") : answer({ result: "none" }, 404)));
