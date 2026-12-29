import { pageLocal } from "../pageStorage";

/* A hidden frame of its own for a script of another company in a public store, sealed: sandbox without
   "allow-same-origin", so the browser itself keeps that script out of the store's page and its forms, its address, and
   every cookie and note this browser keeps for bastah.co, which all the stores share. The two talk only by messages. What
   the script would keep as cookies is kept here for it under `keep`, a key of this store's own.

   The page in the frame (public/frames/…) says { k: "ready" } once it listens, { k: "jar", v } when its script changes
   its cookies, and { k: "failed" } when the script can't be had. */

type Jar = Record<string, string>;
export type SealedFrame = { send: (message: object) => void; stop: () => void };

/* a year and a month: the script writes its cookies again at each visit, so this is counted from the last one */
const KEPT_MS = 395 * 24 * 3_600_000;

function keptJar(key: string): Jar {
  try {
    const v = JSON.parse(pageLocal.getItem(key) ?? "null") as { at?: unknown; jar?: unknown } | null;
    if (!v || typeof v.at !== "number" || Date.now() - v.at > KEPT_MS || !v.jar || typeof v.jar !== "object") return {};
    return cleanJar(v.jar);
  } catch {
    return {};
  }
}
const cleanJar = (v: object): Jar => Object.fromEntries(Object.entries(v).filter(([k, x]) => k.length <= 60 && typeof x === "string" && x.length <= 500).slice(0, 10) as [string, string][]);

export function forgetJar(key: string): void {
  try {
    pageLocal.removeItem(key);
  } catch {
    /* storage blocked: nothing was kept */
  }
}

/** Opens `page` sealed and starts it with { ...start, jar } once it listens; what is sent before then waits for it. */
export function openSealed({ page, title, keep, start, onFail }: { page: string; title: string; keep: string; start: object; onFail: () => void }): SealedFrame {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  /* (the page's address is never told to the frame: it may hold a private link) */
  frame.referrerPolicy = "no-referrer";
  frame.title = title;
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  /* a size, though never seen: a frame with none counts as scrolled to its end */
  frame.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
  let waiting: object[] | null = [];
  /* (a sealed frame has no origin to name, so "*": only this frame's own window is written to) */
  const post = (m: object) => frame.contentWindow?.postMessage(m, "*");
  /* Two tabs of the store are one visitor: with nothing kept yet, one tab at a time starts the script, and the next waits
     until this one's cookies are kept, to start from them */
  let kept: () => void = () => {};
  const begin = () => {
    if (!waiting) return;
    post({ ...start, jar: keptJar(keep) });
    waiting.forEach(post);
    waiting = null;
  };
  const turn = () => {
    if (Object.keys(keptJar(keep)).length || !navigator.locks) return begin();
    navigator.locks
      .request(keep, () => {
        if (!waiting) return;
        const first = !Object.keys(keptJar(keep)).length;
        begin();
        return first ? new Promise<void>((done) => ((kept = done), window.setTimeout(done, 4000))) : undefined;
      })
      .catch(begin);
  };
  /* the cookies as another tab left them */
  const other = (e: StorageEvent) => void (e.key === keep && e.newValue && !waiting && post({ jar: keptJar(keep) }));
  const heard = (e: MessageEvent) => {
    if (!frame.contentWindow || e.source !== frame.contentWindow) return;
    const m = (e.data ?? {}) as { k?: unknown; v?: unknown };
    if (m.k === "ready" && waiting) turn();
    else if (m.k === "jar" && m.v && typeof m.v === "object") {
      try {
        pageLocal.setItem(keep, JSON.stringify({ at: Date.now(), jar: cleanJar(m.v) }));
      } catch {
        /* storage full or blocked: he counts as new next time */
      }
      kept();
    } else if (m.k === "failed") onFail();
  };
  window.addEventListener("message", heard);
  window.addEventListener("storage", other);
  frame.src = page;
  document.body.appendChild(frame);
  return {
    send: (m) => void (waiting ? waiting.length < 50 && waiting.push(m) : post(m)),
    stop() {
      waiting = null;
      kept();
      window.removeEventListener("message", heard);
      window.removeEventListener("storage", other);
      frame.remove();
    },
  };
}
