/* A store's page is drawn and sent once: its loading screen, which costs a second drawing and a second copy of the products,
   is only for a store whose database is slow to answer (page.tsx readyInTime) */
import { isValidElement, Suspense, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rows: vi.fn(), store: vi.fn(), look: vi.fn() }));
/* React keeps cache()'s answers for one visit on the server only: here, for one link name (each visit has its own) */
vi.mock("react", async (real) => ({ ...(await real<object>()), cache: <T,>(f: (k: string) => T) => { const kept = new Map<string, T>(); return (k: string) => { const v = kept.has(k) ? (kept.get(k) as T) : f(k); kept.set(k, v); return v; }; } }));
vi.mock("@/server/publicStore", () => ({ storeRows: db.rows, publicStore: db.store, storeLoadingLook: db.look, returnsWhilePaused: async () => null }));
vi.mock("@/server/customDomains", () => ({ hostOfStore: async () => null }));
vi.mock("@/server/slugHolds", () => ({ movedStore: async () => null }));
vi.mock("@/server/fontFiles", () => ({ fontFiles: async () => [] }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("./PublicStore", () => ({ PublicStore: () => null }));
import StorePage from "./page";

const products = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, name: `p${i}`, description: "long words", price: 5, quantity: 5, category: "Bags" }));
const open = { status: "open", setup: { slug: "s", name: "S" }, design: null, template: null, products, pages: [], freeDelivery: { on: false, min: 0 } };
const later = <T,>(ms: number, v: T) => new Promise<T>((ok) => setTimeout(ok, ms, v));
/* the loading screen in what the page returned, or null */
const loading = (x: ReactNode): { products: Record<string, unknown>[] } | null => {
  if (Array.isArray(x)) return x.map(loading).find(Boolean) ?? null;
  if (!isValidElement<{ children?: ReactNode; fallback?: ReactNode }>(x)) return null;
  if (x.type === Suspense) return (x.props.fallback as { props: { store: { products: Record<string, unknown>[] } } }).props.store;
  return loading(x.props.children);
};
let visit = 0;
/* the page, and how long it took to know what to send */
async function page(q: Record<string, string> = {}) {
  const t0 = Date.now();
  let took = -1;
  const p = StorePage({ params: Promise.resolve({ slug: `s${++visit}` }), searchParams: Promise.resolve(q) }).finally(() => (took = Date.now() - t0));
  p.catch(() => {});
  await vi.advanceTimersByTimeAsync(20_000);
  return { loading: loading(await p), took };
}

beforeEach(() => {
  vi.useFakeTimers();
  db.rows.mockReset().mockImplementation(async () => ({ shop: {}, data: new Map() }));
  db.store.mockReset().mockImplementation(async () => open);
  db.look.mockReset().mockImplementation(async () => open);
});
afterEach(() => void vi.useRealTimers());

it("a store ready soon after its rows is sent alone, and never shaped a second time", async () => {
  db.store.mockImplementation(() => later(400, open));
  expect(await page()).toEqual({ loading: null, took: 400 });
  expect(db.look).not.toHaveBeenCalled();
});

it("the wait starts when the rows are read: slow rows alone bring no loading screen", async () => {
  db.rows.mockImplementation(() => later(4000, { shop: {}, data: new Map() }));
  expect((await page()).loading).toBeNull();
});

it("a slow database: the loading screen after a second and a half, with only the products it can draw", async () => {
  db.store.mockImplementation(() => later(9000, open));
  const got = await page({ p: "250" });
  expect(got.took).toBe(1500);
  const sent = got.loading?.products ?? [];
  expect(sent.length).toBeGreaterThan(40);
  expect(sent.length).toBeLessThan(60);
  /* the product opened is there with its words; the others go without their long ones */
  expect(sent.filter((p) => p.description).map((p) => p.id)).toEqual([250]);
});

it("a busy server is not a slow database: a step that comes late counts once", async () => {
  /* each step's timer comes 600 ms late, as when other visits' pages are being drawn */
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms: number, ...a: unknown[]) => real(f, ms === 100 ? 700 : ms, ...(a as []))) as typeof setTimeout);
  db.store.mockImplementation(() => new Promise((ok) => real(ok, 5000, open)));
  expect((await page()).loading).toBeNull();
  vi.restoreAllMocks();
});

it("a store that can't be read keeps its loading screen, as before; no store and a closed one have none", async () => {
  db.store.mockImplementation(async () => Promise.reject(new Error("down")));
  expect((await page()).loading).not.toBeNull();
  db.rows.mockImplementation(async () => null);
  db.store.mockImplementation(async () => null);
  expect((await page()).loading).toBeNull();
  db.rows.mockImplementation(async () => ({ shop: {}, data: new Map() }));
  db.store.mockImplementation(async () => ({ status: "paused", name: "S" }));
  expect((await page()).loading).toBeNull();
});
