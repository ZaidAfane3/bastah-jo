import { answer } from "@/server/auth";
import { sendPhoto } from "@/server/photoAi";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** A picture on Diwan's Photos page (?which=original: the one it was made from, else the new one): signed-in staff only,
    kept by no cache on the way. The page never shows a store's public address for it. */
export const GET = staffRoute("shops.read", async (req, _staff, { params }) =>
  /^\d{1,18}$/.test(params.id ?? "") ? sendPhoto(params.id, null, req.nextUrl.searchParams.get("which") === "original" ? "original" : "result") : answer({ result: "none" }, 404),
);
