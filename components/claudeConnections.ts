import type { AppConnection, ConnectionsAnswer, ConnectRequest } from "./claudeConnect";
import { isObj } from "./isObj";
import type { Said } from "./merchantApi";
import { isPlanId, type PlanId } from "./plans";

/* What the settings tab «بسطة في Claude» (ClaudeSettings.tsx) and the Allow page (ConnectApp.tsx) make of the server's
   answers (the routes: claudeConnect.ts) */

const planOf = (v: unknown): PlanId | null => (isPlanId(v) ? v : null);
const isApp = (v: unknown): v is AppConnection =>
  isObj(v) && typeof v.id === "string" && typeof v.app === "string" && typeof v.madeAt === "string" && (v.usedAt === null || typeof v.usedAt === "string");

/* `off`: switched off in Diwan; `apps`: what he connected before, which he can still end */
export type ConnectionsState = { is: "loading" } | { is: "off"; apps?: AppConnection[] } | { is: "failed"; said: Said } | { is: "ready"; answer: ConnectionsAnswer };

/** GET /api/connections, as the settings tab shows it */
export function connectionsState(r: Said): ConnectionsState {
  if (r?.status === 403 && r.data.result === "off") return Array.isArray(r.data.apps) ? { is: "off", apps: r.data.apps.filter(isApp) } : { is: "off" };
  if (r?.status !== 200 || r.data.result !== "ok" || !Array.isArray(r.data.apps)) return { is: "failed", said: r };
  return { is: "ready", answer: { allowed: r.data.allowed === true, from: planOf(r.data.from), apps: r.data.apps.filter(isApp) } };
}

/** `signin`: he has to sign in first */
export type RequestState = { is: "loading" } | { is: "signin" } | { is: "expired" } | { is: "off" } | { is: "failed"; said: Said } | { is: "ready"; request: ConnectRequest };

/** GET /api/connections/request, as the Allow page shows it */
export function requestState(r: Said): RequestState {
  if (r?.status === 401) return { is: "signin" };
  if (r?.status === 404 && r.data.result === "expired") return { is: "expired" };
  if (r?.status === 403 && r.data.result === "off") return { is: "off" };
  if (r?.status !== 200 || r.data.result !== "ok" || typeof r.data.app !== "string" || typeof r.data.host !== "string" || !r.data.host) return { is: "failed", said: r };
  const d = r.data;
  return { is: "ready", request: { app: d.app, host: d.host, store: typeof d.store === "string" ? d.store : "", allowed: d.allowed === true, from: planOf(d.from) } };
}

/** What his answer (POST /api/connections/request) leads to: on to the app (`to`), his plan doesn't have it (`plan`), or
    a state of the page. One with an address we don't go to is over all the same: he starts again from the app. */
export function answerState(r: Said): { is: "go"; to: string } | { is: "plan"; from: PlanId | null } | Exclude<RequestState, { is: "loading" | "ready" }> {
  if (r?.status === 200 && r.data.result === "ok") {
    const to = appAddress(r.data.to);
    return to ? { is: "go", to } : { is: "expired" };
  }
  if (r?.status === 403 && r.data.result === "plan") return { is: "plan", from: planOf(r.data.plan) };
  const s = requestState(r);
  return s.is === "ready" || s.is === "loading" ? { is: "failed", said: r } : s;
}

/** Whether a request's host is this same computer (on any port): any program running on it can ask in Claude Code's name */
export const onThisComputer = (host: string): boolean => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

/** The app's address to go on to: https only, or this same computer (an app running on it), else null */
export function appAddress(to: unknown): string | null {
  if (typeof to !== "string") return null;
  try {
    const u = new URL(to);
    const here = u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
    return u.protocol === "https:" || here ? u.href : null;
  } catch {
    return null;
  }
}

/** The tour's one connection, made up: disconnecting it changes the page alone */
export const tourConnections = (now = Date.now()): AppConnection[] => [
  { id: "tour-claude", app: "Claude", madeAt: new Date(now - 9 * 24 * 60 * 60_000).toISOString(), usedAt: new Date(now - 2 * 60 * 60_000).toISOString() },
];
