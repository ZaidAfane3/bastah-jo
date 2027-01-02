import { AI_APPS, aiAppAt, type AiAppId } from "@/components/aiApps";
import { isObj } from "@/components/isObj";

/* The apps that may ask to connect: Claude and ChatGPT (components/aiApps.ts), and no other. An app says who it
   is in one of two ways, both ending in the same check (clientOf): it registers (app/api/oauth/register) and is given its
   app's one id below, or its id is the address of a file about itself: ChatGPT's one file, or one read from claude.ai. Its
   answer goes only to that app's own addresses, letter for letter, or for Claude Code to the computer it runs on, so nobody
   else can ask in an app's name and get the answer. What it calls itself is never used: nameAt. */

/** Where claude.ai (web, desktop, phone) takes the answer */
export const CLAUDE_CALLBACK = AI_APPS.claude.callbacks[0];
/** The ids an app that registers is given: each app's answers go to its own addresses alone, so there is nothing to keep
    about one that registered. Claude's is the one its connections have had since the start. */
export const REGISTERED_ID = "claude";
const REGISTERED: Record<string, AiAppId> = { [REGISTERED_ID]: "claude", chatgpt: "chatgpt" };
/** ChatGPT's id where it doesn't register: the file about itself. Its one address is already known, so the file is never
    fetched, and no other file of chatgpt.com is taken. */
export const CHATGPT_FILE = "https://chatgpt.com/oauth/client.json";

export type Client = { id: string; of: AiAppId; takes: (redirect: string) => boolean };
/** An app on the addresses that are its own on the web */
const known = (id: string, of: AiAppId): Client => ({ id, of, takes: (r) => aiAppAt(r) === of });

/** The ids of apps that could connect before and can't now: Perplexity (1 to 2 Jan 2027, taken out by the owner). A connection one of
    them still holds reads nothing and is listed nowhere, never taken for Claude's (appOfClient) */
export const GONE_IDS: readonly string[] = ["perplexity"];
/** Which app a connection is, by the id it asked with: only Claude's ever had another than the ones above */
export const appOfClient = (id: string): AiAppId => (id === CHATGPT_FILE ? "chatgpt" : Object.hasOwn(REGISTERED, id) ? REGISTERED[id] : "claude");
/** The name of the app at an address `takes` said yes to: one on the merchant's own computer is Claude Code */
export const nameAt = (redirect: string): string => {
  const of = aiAppAt(redirect);
  return of ? AI_APPS[of].name : "Claude Code";
};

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

/** The app of Claude's that a file about itself describes, or null when it is not one this server takes */
export function clientFrom(id: string, doc: unknown): Client | null {
  if (!isObj(doc) || doc.client_id !== id || !Array.isArray(doc.redirect_uris)) return null;
  if (doc.token_endpoint_auth_method !== undefined && doc.token_endpoint_auth_method !== "none") return null;
  const listed = doc.redirect_uris.filter((x): x is string => typeof x === "string" && allowed(x)).slice(0, 20);
  if (!listed.length) return null;
  return { id, of: "claude", takes: (r) => allowed(r) && listed.some((l) => sameRedirect(l, r)) };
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
  if (Object.hasOwn(REGISTERED, id)) return known(id, REGISTERED[id]);
  if (id === CHATGPT_FILE) return known(id, "chatgpt");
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
