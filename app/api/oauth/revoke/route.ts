import { answer, guarded, readBytes, tooMany } from "@/server/auth";
import { revoke } from "@/server/connect/access";
import { logMerchant } from "@/server/merchantLog";
import { revokeStaff } from "@/server/staffConnect/access";

export const dynamic = "force-dynamic";

/* An app says it is done with a token (RFC 7009), as when he removes Bastah inside Claude: his settings then list it no
   more. Asked whatever Diwan's switch says: ending a connection is always possible. A token that isn't one of ours is
   answered like an ended one, as the RFC asks. One of Diwan's own (server/staffConnect) is looked for where those are kept. */
export const POST = guarded(async (req) => {
  if (tooMany(req, "connect-revoke", 3000, 10)) return answer({ error: "slow_down" }, 429);
  const body = await readBytes(req, 8_000);
  const f = new URLSearchParams(body ? Buffer.from(body).toString("utf8") : "");
  const token = f.get("token");
  if (!token) return answer({ error: "invalid_request" }, 400);
  const was = await revoke(token, f.get("client_id"));
  const staff = was ? null : await revokeStaff(req, token, f.get("client_id"));
  if (was === "other-app" || staff === "other-app") return answer({ error: "invalid_grant" }, 400);
  if (was) logMerchant(was.accountId, "app.disconnected", { app: was.app });
  return answer({}, 200);
});
