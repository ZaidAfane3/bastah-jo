import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let lang: "en" | "ar" = "en";
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang }) }));
type Conn = import("./claudeConnections").ConnectionsState;
type Said = import("./merchantApi").Said;
type Ai = import("./aiApps").AiAppId;
let claude: Conn;
const made = (n: number, allowed = true, of: Ai = "claude"): Conn => ({ is: "ready", answer: { allowed, from: allowed ? null : "growth", apps: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, of, app: "Claude", madeAt: "2026-12-20T10:00:00Z", usedAt: null })) } });
vi.mock("./useConnections", async (real) => ({ ...(await real<typeof import("./useConnections")>()), useConnections: () => ({ state: claude, going: [], home: { current: null }, askOff: () => {}, retry: () => {}, box: null }) }));
vi.mock("./DashboardBar", () => ({ DashboardBar: () => null }));
type Ga = import("./GoogleAnalyticsForm").AnalyticsState;
let ga: Ga;
const google = (over: Partial<Extract<Ga, { is: "ready" }>> = {}): Ga => ({ is: "ready", allowed: true, from: null, offered: true, id: "", on: false, ...over });
vi.mock("./GoogleAnalyticsForm", async (real) => ({ ...(await real<typeof import("./GoogleAnalyticsForm")>()), useGoogleAnalytics: () => ({ state: ga, retry: () => {}, onSaved: () => {} }) }));
type Px = import("./MetaPixelForm").PixelState;
let px: Px;
const meta = (over: Partial<Extract<Px, { is: "ready" }>> = {}): Px => ({ is: "ready", allowed: true, from: null, live: true, id: "", on: true, ...over });
vi.mock("./MetaPixelForm", async (real) => ({ ...(await real<typeof import("./MetaPixelForm")>()), usePixelSettings: () => ({ state: px, retry: () => {}, keep: () => {} }) }));
const { Apps, AppPage } = await import("./Apps");
const { aiOf, APPS, appOf } = await import("./appsList");
const { agoText } = await import("./jordanTime");
const { connectionWords } = await import("./useConnections");
const { SettingsTop } = await import("./Settings");
const { MCP_ADDRESS } = await import("./claudeConnect");
const { whyRefused } = await import("./whyRefused");
const { menuEntries } = await import("./dashMenu");
const { GROUPS } = await import("./DashSkeleton");
const { APP_PAGES, isPlatformPage, pageAccess } = await import("./safe");
const robots = (await import("@/app/robots")).default;

/* the Apps page (owner, 29 Dec 2026): the pages only */
describe("the Apps page", () => {
  const html = (l: "en" | "ar", el: React.ReactElement) => {
    lang = l;
    return renderToStaticMarkup(el).replaceAll("&#x27;", "'");
  };
  const soon = { en: "Coming soon", ar: "قريبًا" };

  beforeEach(() => {
    claude = made(0);
    ga = google();
    px = meta();
  });

  it("every card opens its app's page and none is only announced", () => {
    for (const l of ["en", "ar"] as const) {
      const cards = html(l, createElement(Apps)).split("<li ").slice(1);
      expect(cards).toHaveLength(APPS.length);
      APPS.forEach((a, i) => {
        for (const x of [a.name[l], a.line[l], `href="/apps/${a.id}"`]) expect(cards[i]).toContain(x);
        expect(cards[i]).not.toContain(soon[l]);
      });
    }
  });

  it("an AI app is connected on its own page (its button goes down to the steps there), never in Settings", () => {
    for (const l of ["en", "ar"] as const)
      for (const a of APPS) {
        const page = html(l, createElement(AppPage, { app: a }));
        for (const x of [a.name[l], a.about[l], ...a.gets[l]]) expect(page).toContain(x);
        const top = page.slice(0, page.indexOf("</section>"));
        expect(top).not.toContain(soon[l]);
        const ai = aiOf(a.id);
        expect(top.includes("dk-btn")).toBe(!!ai);
        expect(page.includes(MCP_ADDRESS), a.id).toBe(!!ai);
        for (const x of ["claude", "chatgpt", "perplexity"]) for (const at of [`href="#connect-${x}"`, `id="connect-${x}"`]) expect(page.includes(at), `${a.id} ${at}`).toBe(a.id === x);
        /* its tabs: account, notifications, payments to Bastah */
        const settings = html(l, createElement(SettingsTop, { page: "account" }));
        expect([settings.split("<a ").length - 1, settings.includes("Claude")]).toEqual([3, false]);
      }
    expect(appOf("nothing")).toBeUndefined();
  });

  it("the search lists it where the menu has it: last, right under Reports", () => {
    const pages = [...readFileSync("components/GlobalSearch.tsx", "utf8").matchAll(/^ {2}\{ href: "([^"]+)"(?!.*menu: false)/gm)].map((m) => m[1]);
    expect(pages.slice(-2)).toEqual(["/reports", "/apps"]);
  });

  it("connected before, and his plan no longer has Claude: the upgrade is there beside Disconnect", () => {
    const app = appOf("claude");
    if (!app) throw new Error("no such app");
    const top = (n: number, allowed: boolean) => {
      claude = made(n, allowed);
      const page = html("en", createElement(AppPage, { app }));
      return page.slice(0, page.indexOf("</section>"));
    };
    for (const n of [0, 1, 2]) expect([top(n, false), top(n, true)].map((x) => x.split("/settings/plan?plan=growth").length - 1), String(n)).toEqual([1, 0]);
    expect(top(1, false)).toContain("Disconnect");
    expect(top(2, false)).toContain("Manage connections");
  });

  it("Meta Pixel has its form on its own page, and stands by its own answer", () => {
    const app = APPS.find((a) => a.id === "meta-pixel");
    if (!app) throw new Error("no such app");
    claude = made(1);
    ga = google({ id: "G-AB12CD34EF", on: true });
    expect(html("en", createElement(AppPage, { app }))).toContain('id="pixel-id"');
    const id = "123456789012345";
    for (const [state, said] of [
      [meta(), "Ready to connect"],
      [meta({ id }), "Connected"],
      [meta({ id, on: false }), "Turned off"],
      [meta({ id, live: false }), "Paused for now"],
      [meta({ id, allowed: false, from: "growth" }), "In the Launch plan"],
    ] as const) {
      px = state;
      expect(html("en", createElement(Apps)).split("<li ")[APPS.indexOf(app) + 1]).toContain(said);
      const page = html("en", createElement(AppPage, { app }));
      expect(page.slice(0, page.indexOf("</section>"))).toContain(said);
    }
  });

  it("Google Analytics has its form on its own page, and stands by its own answer, not Claude's", () => {
    const app = APPS.find((a) => a.id === "google-analytics");
    if (!app) throw new Error("no such app");
    const page = () => html("en", createElement(AppPage, { app }));
    const card = () => html("en", createElement(Apps)).split("<li ")[APPS.indexOf(app) + 1];
    claude = made(1);
    expect(page()).toContain('id="ga-id"');
    const ID = "G-AB12CD34EF";
    for (const [state, says] of [
      [google(), "Ready to connect"],
      [google({ id: ID, on: true }), "Connected"],
      [google({ id: ID }), "Turned off"],
      [google({ id: ID, on: true, offered: false }), "Paused for now"],
      [google({ id: ID, on: true, allowed: false, from: "growth" }), "In the Launch plan"],
    ] as const) {
      ga = state;
      for (const x of [card(), page()]) expect(x, says).toContain(`>${says}<`);
    }
    for (const s of [{ is: "loading" }, { is: "failed", said: null }] as Ga[]) {
      ga = s;
      expect(/>(Connected|Ready to connect|Turned off|Paused for now)</.test(card())).toBe(false);
    }
    /* no other app's page has the form */
    for (const a of APPS.filter((x) => x !== app)) expect(html("en", createElement(AppPage, { app: a }))).not.toContain('id="ga-id"');
  });

  it("Claude connected: the card says so, and its page has Disconnect in place of Connect", () => {
    const [c] = APPS;
    const top = () => {
      const page = html("en", createElement(AppPage, { app: c }));
      return page.slice(0, page.indexOf("</section>"));
    };
    const card = () => html("en", createElement(Apps)).split("<li ")[1];
    claude = made(1);
    expect(card()).toContain(">Connected<");
    /* in the green box, on the card and on the page */
    for (const x of [card(), top()]) expect(x).toMatch(/bg-success-fill[^>]*>Connected</);
    expect([top().includes(">Connected<"), top().includes(">Disconnect<"), top().includes(">Connect<")]).toEqual([true, true, false]);
    /* when it was last used: the newest of them */
    expect(top()).toContain("Not used yet");
    claude = made(2);
    const hours = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    if (claude.is === "ready") claude.answer.apps.forEach((a, i) => (a.usedAt = hours(i ? 2 : 50)));
    expect(top()).toContain(`Last used: ${agoText(Date.now() - 2 * 3_600_000, "en")}`);
    /* several: each is ended in the list under it */
    claude = made(2);
    expect([top().includes(">Disconnect<"), top().includes('href="#claude-apps"')]).toEqual([false, true]);
    expect(html("en", createElement(AppPage, { app: c })).split('id="claude-apps"')[1].split("</section>")[0].match(/>Disconnect</g)).toHaveLength(2);
    /* a plan without it: which plan has it, and no Connect; one connected before can still be ended, and says it is paused */
    claude = made(0, false);
    for (const x of [card(), top()]) expect([x.includes("In the Launch plan"), /Ready to connect|>Connect</.test(x)]).toEqual([true, false]);
    /* the button pays for that plan (a plan that ended keeps what it has: never his own once more) */
    expect(top()).toMatch(/href="\/settings\/plan\?plan=growth"[^>]*>Upgrade</);
    claude = made(1, false);
    expect([top().includes(">Disconnect<"), top().includes("until your plan has this feature")]).toEqual([true, true]);
    /* being read, or not read: nothing is said that may be wrong */
    for (const s of [{ is: "loading" }, { is: "failed", said: null }] as Conn[]) {
      claude = s;
      for (const x of [card(), top()]) expect(/>(Connected|Ready to connect|Connect|Disconnect)</.test(x)).toBe(false);
    }
  });

  it("each AI app counts only its own connections, on its card and on its page", () => {
    const ids = ["claude", "chatgpt", "perplexity"] as const;
    for (const of of ids)
      for (const n of [1, 2]) {
        claude = made(n, true, of);
        const cards = html("en", createElement(Apps)).split("<li ").slice(1);
        for (const a of APPS.filter((x) => aiOf(x.id))) {
          const his = a.id === of;
          const page = html("en", createElement(AppPage, { app: a }));
          const top = page.slice(0, page.indexOf("</section>"));
          for (const x of [cards[APPS.indexOf(a)], top]) expect([x.includes(">Connected<"), x.includes(">Ready to connect<")], `${of} on ${a.id}`).toEqual([his, !his]);
          expect([top.includes(">Disconnect<"), page.includes(`id="${a.id}-apps"`)]).toEqual([his && n === 1, his && n === 2]);
        }
      }
    /* one of each: every page has its own and no list */
    claude = made(1);
    if (claude.is === "ready") claude.answer.apps = ids.map((of) => ({ id: of, of, app: of, madeAt: "2026-12-20T10:00:00Z", usedAt: null }));
    for (const id of ids) {
      const app = appOf(id);
      if (!app) throw new Error("no such app");
      const page = html("en", createElement(AppPage, { app }));
      expect([page.match(/>Disconnect</g)?.length, page.includes("-apps\"")]).toEqual([1, false]);
    }
  });

  it("another app's page shows nothing of Claude's connection", () => {
    claude = made(1);
    if (claude.is === "ready") claude.answer.apps[0].usedAt = new Date(Date.now() - 2 * 3_600_000).toISOString();
    for (const l of ["en", "ar"] as const)
      for (const a of APPS.filter((x) => x.id !== "claude")) {
        const page = html(l, createElement(AppPage, { app: a }));
        const top = page.slice(0, page.indexOf("</section>"));
        expect(top).not.toContain(soon[l]);
        for (const x of [connectionWords[l].used(agoText(Date.now() - 2 * 3_600_000, l)), connectionWords[l].unused, connectionWords[l].off]) expect(top).not.toContain(x);
      }
  });

  it("the connections not read: each AI app's page says so with Try again, and the other apps' pages don't", () => {
    /* no internet, then an answer that isn't the list: the reason is the known one, or the page's own */
    for (const said of [null, { status: 500, data: {} }] as Said[]) {
      claude = { is: "failed", said };
      for (const l of ["en", "ar"] as const)
        for (const a of APPS) {
          const page = html(l, createElement(AppPage, { app: a }));
          for (const x of [whyRefused(l, said) || connectionWords[l].failed, `>${connectionWords[l].retry}<`, 'role="alert"']) expect(page.includes(x)).toBe(!!aiOf(a.id));
        }
    }
  });

  it("the loading screens draw the menu with its real rows, so it does not jump", () => {
    const rows = menuEntries("ar");
    for (const [key, [at, subs]] of Object.entries(GROUPS)) expect([key, rows[at].key, rows[at].sub?.length]).toEqual([key, key, subs]);
  });

  it("is the last row of the menu, right after Reports, for signed-in merchants only, and no store can take its address", () => {
    for (const l of ["en", "ar"] as const) {
      expect(menuEntries(l).slice(-2).map((e) => e.href)).toEqual(["/reports", "/apps"]);
      expect(menuEntries(l).flatMap((e) => e.sub ?? []).some((s) => s.href === "/apps")).toBe(false);
    }
    expect(["/apps", "/apps/claude", "/apps/chatgpt", "/apps/perplexity"].map((p) => pageAccess(p, ""))).toEqual(Array(4).fill("merchant"));
    expect(APP_PAGES.has("apps") && isPlatformPage("apps")).toBe(true);
    vi.stubEnv("SEARCH_INDEXING", "on");
    expect(JSON.stringify(robots())).toContain('"/apps/"');
    vi.unstubAllEnvs();
  });
});
