import type { NextRequest } from "next/server";
import { answer, readJson } from "@/server/auth";
import { audit, staffRoute } from "@/server/staff";
import { CONFIRM_MINUTES, confirmPassword, forgetConfirmation } from "@/server/staffConfirm";

export const dynamic = "force-dynamic";

/* Unlocking a locked setting (Diwan > Platform settings): the legal pages every new store starts with, or, with
   { for: "plan_cliq" }, the CliQ name merchants pay for their plans to. Only an owner can, and only by typing
   his own password again: { password }. The server remembers the unlock on this sign-in for 10 minutes
   (server/staffConfirm.ts); the settings route refuses to save either without it. Answers "ok", or 403 "owner-only",
   "wrong", "no-password" (the account has none, like the local dev owner), "no-session", or 429 "slow-down". Every try is in
   the activity log, never the password. DELETE locks again (the page is left). */
const LOCKED = {
  store_legal_templates: "settings.legal_unlock",
  plan_cliq: "settings.cliq_unlock",
} as const;

export const POST = staffRoute("settings", async (req: NextRequest, me) => {
  if (me.role !== "owner") return answer({ result: "owner-only" }, 403);
  const body = await readJson(req, 1_000);
  const id = body?.for === "plan_cliq" ? "plan_cliq" : "store_legal_templates";
  const target = { type: "setting", id };
  const r = await confirmPassword(req, me, body?.password);
  if (r === "ok") {
    await audit(req, me.id, LOCKED[id], target, null, { minutes: CONFIRM_MINUTES });
    return answer({ result: "ok", minutes: CONFIRM_MINUTES });
  }
  if (r !== "slow-down") await audit(req, me.id, `${LOCKED[id]}_failed`, target, null, { why: r });
  return answer({ result: r }, r === "slow-down" ? 429 : 403);
});

export const DELETE = staffRoute("settings", async (req: NextRequest) => {
  await forgetConfirmation(req);
  return answer({ result: "ok" });
});
