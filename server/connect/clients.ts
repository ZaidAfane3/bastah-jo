import { isObj } from "@/components/isObj";
import { cleanLine } from "@/components/safe";

/* The apps that may ask to connect: Claude's own only. An app says who it is in one of two ways, both ending in the same
   check (clientOf): it registers (app/api/oauth/register) and is given the one name below, or its id is the address of a
   file about itself, read only from claude.ai. Its answer goes only to Claude's own address, or for Claude Code to the
   computer it runs on, so nobody else can ask in Claude's name and get the answer. */

/** Where claude.ai (web, desktop, phone) takes the answer */
export const CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
/** The id every app that registers is given: only one kind of app can (its answer goes to CLAUDE_CALLBACK alone), so
    there is nothing to keep about it */
export const REGISTERED_ID = "claude";

export type Client = { id: string; app: string; takes: (redirect: string) => boolean };

const parse = (u: string): URL | null => {
  try {
    return new URL(u);
  } catch {
    return null;
  }
};
/* a program on the merchant's own computer: any port */
const isLoopback = (u: URL) => u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1") && !u.username && !u.password && !u.search && !u.hash;

/** Whether an address the app gave now is one its file lists: exactly, or on this computer with any port */
export function sameRedirect(listed: string, given: string): boolean {
  if (listed === given) return true;
  const [a, b] = [parse(listed), parse(given)];
  return !!a && !!b && isLoopback(a) && isLoopback(b) && a.hostname === b.hostname && a.pathname === b.pathname;
}

const allowed = (redirect: string): boolean => {
  const u = parse(redirect);
  return redirect === CLAUDE_CALLBACK || (!!u && isLoopback(u));
};

/** The app a file about itself describes, or null when it is not one this server takes */
export function clientFrom(id: string, doc: unknown): Client | null {
  if (!isObj(doc) || doc.client_id !== id || !Array.isArray(doc.redirect_uris)) return null;
  if (doc.token_endpoint_auth_method !== undefined && doc.token_endpoint_auth_method !== "none") return null;
  const listed = doc.redirect_uris.filter((x): x is string => typeof x === "string" && allowed(x)).slice(0, 20);
  if (!listed.length) return null;
  return { id, app: cleanLine(doc.client_name, 40) || "Claude", takes: (r) => allowed(r) && listed.some((l) => sameRedirect(l, r)) };
}

/** An app's id that is the address of its file: on claude.ai alone, so the server never fetches an address a stranger chose */
export function clientFile(id: string): URL | null {
  if (id.length > 300) return null;
  const u = parse(id);
  return u && u.protocol === "https:" && u.host === "claude.ai" && u.pathname !== "/" && !u.username && !u.password && !u.hash && u.href === id ? u : null;
}

const FILE_MAX = 32_000;
const KEEP_MS = 3_600_000;
const kept = new Map<string, { at: number; client: Client }>();

/** The app with this id, or null (unknown, or its file could not be read) */
export async function clientOf(id: string): Promise<Client | null> {
  if (id === REGISTERED_ID) return { id, app: "Claude", takes: (r) => r === CLAUDE_CALLBACK };
  const file = clientFile(id);
  if (!file) return null;
  const had = kept.get(id);
  if (had && Date.now() - had.at < KEEP_MS) return had.client;
  try {
    const r = await fetch(file, { redirect: "error", headers: { accept: "application/json" }, signal: AbortSignal.timeout(5_000) });
    const text = r.ok && Number(r.headers.get("content-length") ?? 0) <= FILE_MAX ? await r.text() : "";
    const client = text && text.length <= FILE_MAX ? clientFrom(id, JSON.parse(text)) : null;
    if (client) {
      if (kept.size >= 50) kept.clear();
      kept.set(id, { at: Date.now(), client });
    }
    return client;
  } catch (e) {
    console.error("[connect] the app's file could not be read:", id, (e as Error)?.message ?? e);
    return null;
  }
}
