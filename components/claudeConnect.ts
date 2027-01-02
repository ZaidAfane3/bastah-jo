/* «بسطة في Claude» / "Bastah in Claude" (owner, 27 Dec 2026): a merchant connects Claude to his store, presses Allow
   once, then asks about his orders, products and reports. Claude only reads, and never gets a customer's details. What
   the pages and the server share: the addresses, the prompt the website's button copies, and what the routes answer.
   The plans that have it: components/plans.ts claudeConnect. */

import type { AiAppId } from "./aiApps";
import type { PlanId } from "./plans";
import { SITE_HOST } from "./siteAddress";

/** Where Claude connects: the address a merchant pastes in Claude (app/api/mcp) */
export const MCP_PATH = "/api/mcp";
export const MCP_ADDRESS = `https://${SITE_HOST}${MCP_PATH}`;
/** The public guide an AI app reads first (app/SKILL.md) */
export const SKILL_ADDRESS = `https://${SITE_HOST}/SKILL.md`;

/** What the website's button copies */
export const AGENT_PROMPT = {
  en: `Read ${SKILL_ADDRESS} and follow it to help me start a Bastah store, or connect the one I already have. Ask me which one I need first. Never ask me for a password, a code or card details.`,
  ar: `اقرأ ${SKILL_ADDRESS} واتبع ما فيه لتساعدني في فتح متجر على بسطة أو ربط متجري الحالي. اسألني أولًا أيّهما أريد. لا تطلب مني كلمة مرور أو رمزًا أو بيانات بطاقة.`,
};

/** Claude's own icon on the website: beside its answers in the chat (site/ClaudeChat.tsx) and on the button that copies the
    prompt (AgentButton.tsx; owner, 28 Dec 2026). Anthropic has been asked and has not answered: if it says no, or the site
    opens to the public without its yes (docs/ON-LAUNCH.md), set this to false and Bastah's own icons show instead. The icon's
    file is the chat kit's, as it is. The button shows Claude's star, in the icon's own orange, without the square
    behind it (owner, 29 Dec 2026), beside the marks of ChatGPT and Perplexity (owner, 1 Jan 2027, aiApps.ts): each drawing
    with its shape and colour unchanged. Off, the button shows Bastah's spark in place of all three. */
export const SHOW_CLAUDE_ICON: boolean = true;
export const CLAUDE_ICON = "/landing/claude-chat/claude-icon.webp";
export const CLAUDE_STAR = "/landing/claude-chat/claude-star.webp";

/** One connection, as its app's page lists it: GET /api/connections. `of`: which app it is (aiApps.ts) */
export type AppConnection = { id: string; of: AiAppId; app: string; madeAt: string; usedAt: string | null };
/** GET /api/connections → { result: "ok" } with this.
    POST /api/connections { disconnect: id } → { result: "ok" }: the app stops at once (one already gone: "ok" too) */
export type ConnectionsAnswer = { allowed: boolean; from: PlanId | null; apps: AppConnection[] };

/** The Allow page (/connect?request=<id>): GET /api/connections/request?id=<id> → { result: "ok" } with this;
    404 { result: "expired" } when the request is unknown, used or older than 10 minutes.
    Signed out: 401, as every merchant route answers. A request that could not be accepted at all opens /connect?error=1.
    POST /api/connections/request { id, allow: true | false } → { result: "ok", to }: the address to go on to (the app's
    own, checked by the server); 403 planRefusal when his plan doesn't have it (allow only); 404 { result: "expired" }.
    `host`: where that address is, from the request the server kept. */
export type ConnectRequest = { app: string; host: string; store: string; allowed: boolean; from: PlanId | null };
