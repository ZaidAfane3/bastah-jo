/* «Diwan في Claude» / "Diwan in Claude" (owner, 1 Jan 2027): a member of Bastah's team connects Claude to Diwan and asks
   about the platform. Claude only reads. It has nothing to do with the merchants' «بسطة في Claude»
   (components/claudeConnect.ts): its own address, tables, tokens and switch. What the pages and the server share. */

import { SITE_HOST } from "../siteAddress";

/** Where Claude connects: the address a staff member pastes in Claude (app/api/diwan/mcp) */
export const STAFF_MCP_PATH = "/api/diwan/mcp";
export const STAFF_MCP_ADDRESS = `https://${SITE_HOST}${STAFF_MCP_PATH}`;
/** Diwan's page of it: the address, the steps and the connections */
export const STAFF_CLAUDE_PAGE = "/diwan/claude";
/** The page where a staff member allows it (app/diwan/allow) */
export const STAFF_ALLOW_PAGE = "/diwan/allow";
/** How long a connection lasts, however often it is used: then it is connected again */
export const STAFF_CLAUDE_DAYS = 30;

/** One connection, as the page lists it. `who`: whose it is */
export type StaffConnection = { id: string; app: string; madeAt: string; usedAt: string | null; endsAt: string; who: { id: string; name: string } };
/** GET /api/diwan/claude → { result: "ok" } with this. `others`: the rest of the team's, for whoever may manage staff
    (null: not theirs to see). POST { disconnect: id } → { result: "ok" }, one already gone too. */
export type StaffConnectionsAnswer = { on: boolean; mine: StaffConnection[]; others: StaffConnection[] | null };
/** GET /api/diwan/claude/request?id= → { result: "ok" } with this; 404 { result: "expired" }; 403 { result: "off" } while
    the switch in Diwan > Settings is off. POST { id, allow, myPassword } → { result: "ok", to }; the staff member's own
    password is needed to allow (server/staffConfirm.ts passwordAgain), not to cancel. */
export type StaffConnectRequest = { app: string; host: string };
