/* A store on a paid theme it did not buy goes back to the free one from the home page (ThemeAccessNotice.tsx): the code of
   the themes comes only for such a store, and what failed is looked at again on the next visit. */
import { beforeEach, expect, it, vi } from "vitest";
import type { ThemesValue } from "./store/design";

const now = vi.hoisted(() => ({ me: "", access: true, bought: [] as string[], themes: null as unknown, gone: false, asked: 0, left: [] as string[], note: new Map<string, string>(), state: null as unknown, ends: [] as (() => void)[] }));
vi.mock("react", async (real) => ({
  ...(await real<object>()),
  useState: (first: unknown) => [first, (to: unknown) => void (now.state = to)],
  useRef: (current: unknown) => ({ current }),
  useEffect: (run: () => (() => void) | undefined) => void now.ends.push(run() ?? (() => {})),
}));
vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }), usePrefsReady: () => true }));
vi.mock("./demoSandbox", () => ({ isOwnCopy: () => false, signedInAs: () => now.me }));
vi.mock("./merchantApi", () => ({ onServer: () => true }));
vi.mock("./pageStorage", () => ({ pageTab: { getItem: (k: string) => now.note.get(k) ?? null, setItem: (k: string, v: string) => void now.note.set(k, v), removeItem: (k: string) => void now.note.delete(k) } }));
vi.mock("./themeAccess", () => ({ refreshThemeAccess: async () => now.access, themeAccess: () => ({ paid: new Set(["layan"]), bought: new Set(now.bought) }) }));
vi.mock("./store/memory", () => ({ ready: async () => true, kindNow: () => now.themes }));
vi.mock("./lateCode", () => ({ lateCode: async (load: () => unknown) => (now.asked++, now.gone ? null : load()) }));
vi.mock("./catalog", () => ({ refreshCatalog: async () => true }));
vi.mock("./themes", () => ({ findTheme: () => ({ name: { en: "Layan", ar: "ليان" } }), themeAddress: (id: string) => id, leaveUnboughtTheme: async () => (now.left.push("layan"), "layan") }));
const { ThemeAccessNotice } = await import("./ThemeAccessNotice");

const NAMED = { name: { en: "Layan", ar: "ليان" }, address: "layan" };
const on = (active: string, custom: Partial<ThemesValue["custom"][number]>[] = []) => (now.themes = { owned: [], names: {}, active, custom });
/** A visit to the home page: how often the themes' code was asked for, the themes left, and what is said */
async function visit() {
  Object.assign(now, { asked: 0, left: [], state: null });
  ThemeAccessNotice();
  await new Promise((r) => setTimeout(r, 5));
  return [now.asked, now.left, now.state];
}
const leavePage = () => now.ends.splice(0).forEach((end) => end());
let n = 0;
beforeEach(() => {
  leavePage();
  now.note.clear();
  Object.assign(now, { me: `m${++n}@x.com`, access: true, bought: [], gone: false });
});

it("no theme's code for a free theme, a bought one, his own design, or when the server can't say", async () => {
  on("");
  expect(await visit()).toEqual([0, [], null]);
  for (const [active, bought, access] of [["mada", [], true], ["layan", ["layan"], true], ["mine-1", [], true], ["layan", [], false]] as const) {
    now.me = `m${++n}@x.com`;
    Object.assign(now, { bought, access });
    on(active, [{ id: "mine-1" }]);
    expect(await visit()).toEqual([0, [], null]);
  }
});

it("leaves a paid theme he did not buy, or his copy of one, and says it until he leaves the page", async () => {
  for (const active of ["layan", "mine-2"]) {
    now.me = `m${++n}@x.com`;
    on(active, [{ id: "mine-2", from: "layan" }]);
    expect(await visit()).toEqual([1, ["layan"], NAMED]);
    /* the page loaded again: still said */
    expect(now.note.size).toBe(1);
    expect(await visit()).toEqual([1, [], NAMED]);
    leavePage();
    expect(await visit()).toEqual([0, [], null]);
  }
});

it("the code did not come: nothing changes, and the next visit does it", async () => {
  on("layan");
  now.gone = true;
  expect(await visit()).toEqual([1, [], null]);
  leavePage();
  now.gone = false;
  expect(await visit()).toEqual([1, ["layan"], NAMED]);
});
