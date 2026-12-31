/* A name with letters or an emoji our font lacks: the drawing engine (the real one here) asks an outside host for them.
   When that fails, the card is not kept and nobody waits for long (server/outsideLetters.ts). No outside host is asked. */
import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const now = vi.hoisted(() => ({ name: "" }));
vi.mock("@/server/auth", () => ({ tooMany: () => false }));
vi.mock("@/server/db", () => ({ db: async () => ({}) }));
vi.mock("@/server/publicStore", () => ({ publicStore: async () => ({ status: "open", setup: { name: now.name, slug: "gifts", color: "#ae72ff" }, products: [] }) }));

let GET: typeof import("./route").GET;
let host: (url: string) => Promise<Response>;
let outside: string[] = [];
const never = (_url: string, signal?: AbortSignal | null) => new Promise<Response>((_, no) => signal?.addEventListener("abort", () => no(signal.reason)));
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><circle fill="#DD2E44" cx="18" cy="18" r="18"/></svg>';
const working = async (url: string) => {
  if (url.endsWith(".svg")) return new Response(SVG);
  if (url.includes("&text=")) return new Response("src: url(https://fonts.gstatic.com/a.ttf) format('truetype')");
  if (url.includes("css2")) return new Response("font-family: 'Noto Sans JP'; unicode-range: U+3000-9FFF;");
  return new Response(new Uint8Array(await readFile("public/og/readex-pro-bold.ttf")));
};
const ask = async () => {
  const r = await GET(new NextRequest("http://localhost/gifts/og.png"), { params: Promise.resolve({ slug: "gifts" }) } as unknown as Parameters<typeof GET>[1]);
  const b = Buffer.from(await r.arrayBuffer());
  return { bastahs: b.toString() === "bastah", cache: r.headers.get("cache-control"), bytes: b };
};
const HOUR = "public, max-age=3600, stale-while-revalidate=86400";
const MINUTE = "public, max-age=60";

const real = globalThis.fetch;
beforeEach(async () => {
  vi.resetModules();
  ({ GET } = await import("./route"));
  outside = [];
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    /* the engine's own layout code */
    if (url.startsWith("data:")) return real(input, init);
    if (url.endsWith("/opengraph-image.png")) return new Response("bastah");
    outside.push(url);
    return host === never ? never(url, init?.signal) : host(url);
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("letters our font lacks", () => {
  it("an ordinary name asks no outside host", async () => {
    host = never;
    now.name = "متجر Gifts 2026";
    expect((await ask()).cache).toBe(HOUR);
    expect(outside).toEqual([]);
  });

  /* another letter and emoji in each test: the engine remembers the ones it was given */
  it.each([
    ["the host can't be reached", async () => Promise.reject(new TypeError("fetch failed")), "日", "🌸"],
    ["the host answers with an error", async () => new Response("<html>busy</html>", { status: 503 }), "本", "🌹"],
    ["the host never answers", never, "語", "🌻"],
  ])("%s: the card is not kept, and is drawn whole once the host is back", async (_why, broken, letter, emoji) => {
    for (const mark of [letter, emoji]) {
      host = broken as typeof host;
      now.name = `Gifts ${mark}`;
      const first = await ask();
      expect(first.cache).toBe(MINUTE);
      /* the engine can't draw a card at all without its emoji */
      expect(first.bastahs).toBe(mark === emoji);
      host = working;
      outside = [];
      const second = await ask();
      expect(outside.length).toBeGreaterThan(0);
      expect(second.bastahs).toBe(false);
      expect(second.cache).toBe(HOUR);
      outside = [];
      expect((await ask()).bytes.equals(second.bytes)).toBe(true);
      expect(outside).toEqual([]);
    }
  }, 20_000);

  it("other requests' fetches go on as they were, while a card waits too", async () => {
    host = never;
    now.name = "Gifts 店";
    const card = ask();
    await vi.waitFor(() => expect(outside.length).toBe(1));
    const init = { headers: { a: "b" } };
    const seen = vi.fn(async () => new Response("no", { status: 503 }));
    host = seen;
    const r = await fetch("https://example.test/x", init);
    expect([r.status, await r.text()]).toEqual([503, "no"]);
    expect((await card).cache).toBe(MINUTE);
  }, 20_000);
});
