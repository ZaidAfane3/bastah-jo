/* The drawing engine (the real one here) asks an outside host for letters and emoji our font lacks. A card with none of
   those is kept and asks nobody; any other is drawn for each request, as if nothing were ever kept, and holds nobody up
   (server/shareCards.ts ownLetters). No outside host is asked here. */
import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ownLetters } from "@/server/shareCards";

vi.mock("@/server/auth", () => ({ tooMany: () => false }));
vi.mock("@/server/db", () => ({ db: async () => ({}) }));
/* the store's name is its link here */
vi.mock("@/server/publicStore", () => ({ publicStore: async (slug: string) => ({ status: "open", setup: { name: slug, slug: "gifts", color: "#ae72ff" }, products: [{ id: 1, name: "Mug 🌼", price: 5 }] }) }));

let GET: typeof import("./route").GET;
let host: () => Promise<Response>;
let outside = 0;
const real = globalThis.fetch;
const down = () => Promise.reject(new TypeError("fetch failed"));
const EMOJI = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><circle fill="#DD2E44" cx="18" cy="18" r="18"/></svg>';
const ask = async (name: string, query = "") => {
  const r = await GET(new NextRequest(`http://localhost/gifts/og.png${query}`), { params: Promise.resolve({ slug: name }) } as unknown as Parameters<typeof GET>[1]);
  return Buffer.from(await r.arrayBuffer());
};

beforeEach(async () => {
  vi.resetModules();
  ({ GET } = await import("./route"));
  outside = 0;
  host = down;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    /* the engine's own layout code */
    if (String(input).startsWith("data:")) return real(input, init);
    if (String(input).endsWith("/opengraph-image.png")) return new Response("bastah");
    outside++;
    return host();
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => void vi.unstubAllGlobals());

describe("a card's letters", () => {
  it("every letter taken as our own is drawn without asking anyone, alone, joined and mixed", async () => {
    const all = Array.from({ length: 0x10000 }, (_, i) => String.fromCharCode(i)).filter(ownLetters);
    expect(all.length).toBeGreaterThan(250);
    const data = await readFile("public/og/readex-pro-bold.ttf");
    const draw = (children: string) => new ImageResponse(({ type: "div", props: { style: { display: "flex", flexWrap: "wrap", width: 600, fontSize: 12, fontFamily: "Readex" }, children } }) as never, { width: 600, height: 400, fonts: [{ name: "Readex", data, weight: 700 }] }).arrayBuffer();
    let seed = 7;
    const any = () => all[(seed = (seed * 1103515245 + 12345) % 2147483648) % all.length];
    const texts = [all.join(" "), all.join(""), all.map((c) => `ب${c}ا`).join(" "), all.map((c) => `a${c}1`).join(" "), ...Array.from({ length: 20 }, () => Array.from({ length: 60 }, any).join(""))];
    for (const t of texts) {
      await draw(t);
      expect(outside, t).toBe(0);
    }
    /* the engine does ask for others */
    await draw("א");
    expect(outside).toBeGreaterThan(0);
  }, 60_000);

  it("ordinary names are kept; ones with an emoji, another alphabet or a rare Arabic letter are not", () => {
    for (const t of ["متجر Gifts 2026", "عُطور فاخرة، ١٢ مل", "Café – 50% & more™", "دهن الورد (جديد)", ""]) expect(ownLetters(t), t).toBe(true);
    for (const t of ["Gifts 🌸", "حلويات ❤", "1️⃣", "Дом", "家", "چاي", "ﷺ", "a\u200db", "\ud83c"]) expect(ownLetters(t), t).toBe(false);
  });

  it("an ordinary card is kept, its product with an emoji is drawn each time, as the host answers that time", async () => {
    const first = await ask("متجر Gifts");
    expect((await ask("متجر Gifts")).equals(first)).toBe(true);
    expect(outside).toBe(0);
    /* the host is down: the engine can't draw the emoji, so Bastah's card */
    expect((await ask("Gifts", "?p=1")).toString()).toBe("bastah");
    expect((await ask("Gifts", "?p=1")).toString()).toBe("bastah");
    expect(outside).toBe(2);
    host = async () => new Response(EMOJI);
    expect((await ask("Gifts", "?p=1")).toString()).not.toBe("bastah");
  });

  it("cards waiting for ever on the outside host hold up no other card", async () => {
    host = () => new Promise<never>(() => {});
    for (const n of ["🌹", "🌻", "🌷"]) void ask(`Stuck ${n}`);
    await vi.waitFor(() => expect(outside).toBe(3));
    const png = await ask("Gifts");
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });
});
