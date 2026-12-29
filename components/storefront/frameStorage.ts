import { pageLocal } from "../pageStorage";

/* An outside app's script (Meta Pixel: pixel.ts) runs in a hidden frame of a store, and that frame has Bastah's own address.
   Every store is on that one address, so left alone the script would share one set of cookies between all stores (the id
   Meta gives a browser, and the ad he came from, would go from one store to the next), and could read what the browser
   keeps for Bastah: Meta's own script looks through localStorage for past searches. So before the script loads, its
   frame gets cookies and storage of its own:
   - cookies: kept in this browser for one app in one store, under one key, and never sent to Bastah's server;
   - localStorage and sessionStorage: empty, and gone with the frame;
   - the other places a script can keep things in: not there.
   forgetFrame deletes all of it, when the visitor changes his mind. */

type Kept = Record<string, { v: string; until: number }>;
const jarKey = (app: string, slug: string) => `bastah-app:${app}:${slug.toLowerCase()}`;
/* a browser keeps about as many cookies of one site; each at most 4 KB */
const COOKIES_MAX = 50;
const COOKIE_MAX = 4096;

function readJar(key: string): Kept {
  const out: Kept = Object.create(null);
  try {
    const kept: unknown = JSON.parse(pageLocal.getItem(key) ?? "{}");
    if (typeof kept !== "object" || kept === null) return out;
    for (const [name, c] of Object.entries(kept)) if (typeof c?.v === "string" && typeof c.until === "number" && c.until > Date.now()) out[name] = { v: c.v, until: c.until };
  } catch {
    /* nothing kept, or storage blocked */
  }
  return out;
}
function writeJar(key: string, jar: Kept): void {
  try {
    if (Object.keys(jar).length) pageLocal.setItem(key, JSON.stringify(jar));
    else pageLocal.removeItem(key);
  } catch {
    /* storage blocked or full: the cookies hold for this page */
  }
}

/** document.cookie, for one app in one store: what a script writes, it reads back; the domain and path it asks for are not used */
export function cookieJar(app: string, slug: string): { get: () => string; set: (cookie: string) => void } {
  const key = jarKey(app, slug);
  /* cookies without an end live as long as the page; also the others, when the browser keeps nothing */
  const here: Kept = Object.create(null);
  const all = (): Kept => {
    const jar = { ...here, ...readJar(key) };
    for (const [name, c] of Object.entries(jar)) if (c.until <= Date.now()) delete jar[name];
    return jar;
  };
  return {
    get: () => Object.entries(all()).map(([name, c]) => `${name}=${c.v}`).join("; "),
    set: (cookie) => {
      const [pair, ...rest] = String(cookie).split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, Math.max(eq, 0)).trim();
      if (!name || pair.length > COOKIE_MAX) return;
      let until = Infinity;
      let byAge = false;
      for (const part of rest) {
        const [k, ...v] = part.split("=");
        const what = k.trim().toLowerCase();
        const value = v.join("=").trim();
        /* max-age wins over expires, as in a browser */
        if (what === "max-age" && /^-?\d+$/.test(value)) {
          until = Date.now() + Number(value) * 1000;
          byAge = true;
        } else if (what === "expires" && !byAge && !Number.isNaN(Date.parse(value))) until = Date.parse(value);
      }
      const jar = readJar(key);
      delete here[name];
      delete jar[name];
      if (until > Date.now()) {
        const c = { v: pair.slice(eq + 1).trim(), until };
        if (Object.keys(jar).length < COOKIES_MAX) {
          here[name] = c;
          if (until !== Infinity) jar[name] = c;
        }
      }
      writeJar(key, jar);
    },
  };
}

/* a Storage of its own, in memory */
function emptyStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => Array.from(m.keys())[i] ?? null,
    getItem: (k: string) => m.get(String(k)) ?? null,
    setItem: (k: string, v: string) => void m.set(String(k), String(v)),
    removeItem: (k: string) => void m.delete(String(k)),
    clear: () => m.clear(),
  };
}

/** Gives a frame's window its own cookies and storage. Called before any outside script loads in it. false: this browser
    doesn't allow it, and the script must not be loaded. */
export function isolateFrame(win: Window, app: string, slug: string): boolean {
  try {
    const jar = cookieJar(app, slug);
    Object.defineProperty(win.document, "cookie", { configurable: false, get: jar.get, set: jar.set });
    for (const name of ["localStorage", "sessionStorage"]) {
      const own = emptyStorage();
      Object.defineProperty(win, name, { configurable: false, get: () => own });
    }
    for (const name of ["indexedDB", "caches", "cookieStore"]) Object.defineProperty(win, name, { configurable: false, get: () => undefined });
    return true;
  } catch {
    return false;
  }
}

/** Deletes what an app's script kept for one store in this browser */
export function forgetFrame(app: string, slug: string): void {
  try {
    pageLocal.removeItem(jarKey(app, slug));
  } catch {
    /* storage blocked: nothing was kept */
  }
}
