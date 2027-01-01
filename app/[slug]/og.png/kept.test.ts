/* A share card already drawn is sent again only while everything on it is still so (server/shareCards.ts): the store is
   read afresh for every request, and a picture that is gone or a store that closed is never shown from memory. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import sharp from "sharp";

const now = vi.hoisted(() => ({ store: null as unknown, live: new Map<string, string>(), drawn: 0, read: true, asked: [] as string[] }));
vi.mock("next/og", () => ({ ImageResponse: class extends Response { constructor() { super(`card ${++now.drawn}`); } } }));
vi.mock("@/server/auth", () => ({ tooMany: () => false }));
vi.mock("@/server/db", () => ({ db: async () => ({}) }));
vi.mock("@/server/media", () => ({ shownMedia: async (_: unknown, ids: string[]) => new Map([...now.live].filter(([id]) => ids.includes(id))) }));
vi.mock("@/server/publicStore", () => ({ publicStore: async () => now.store }));

const LOGO = "L".repeat(24);
const PIC = "P".repeat(24);
type Over = { setup?: object; product?: object };
const store = (x: Over = {}, status = "open") => ({
  status,
  setup: { name: "Gifts", slug: "gifts", color: "#ae72ff", logo: `/media/${LOGO}`, ...x.setup },
  products: [{ id: 1, name: "Mug", nameEn: "Mug", nameAr: "كوب", price: 12, images: [`/media/${PIC}`], ...x.product }],
});
let GET: typeof import("./route").GET;
const ask = async (query = "?p=1") => {
  const r = await GET(new NextRequest(`http://localhost/gifts/og.png${query}`), { params: Promise.resolve({ slug: "gifts" }) } as unknown as Parameters<typeof GET>[1]);
  return { text: await r.text(), cache: r.headers.get("cache-control") };
};

beforeEach(async () => {
  vi.resetModules();
  ({ GET } = await import("./route"));
  const photo = new Uint8Array(await sharp({ create: { width: 8, height: 8, channels: 3, background: "#884422" } }).webp().toBuffer());
  Object.assign(now, { store: store(), live: new Map([[LOGO, "a"], [PIC, "b"]]), drawn: 0, read: true, asked: [] });
  vi.stubGlobal("fetch", async (url: string) => {
    now.asked.push(url);
    if (url.endsWith("/opengraph-image.png")) return new Response("bastah");
    return now.read ? new Response(photo) : new Response(null, { status: 503 });
  });
});

describe("a kept share card", () => {
  it("is drawn once, its pictures read once, and sent again", async () => {
    expect((await Promise.all([ask(), ask(), ask()])).map((x) => x.text)).toEqual(["card 1", "card 1", "card 1"]);
    expect((await ask()).text).toBe("card 1");
    expect(now.asked.map((u) => u.replace(/^.*\/media/, "/media")).sort()).toEqual([`/media/${LOGO}`, `/media/${PIC}`]);
  });

  it("anything new on it shows on the next request, and the old one again when it is put back", async () => {
    await ask();
    const changes: Over[] = [
      { product: { price: 13 } }, { product: { sale: 9 } }, { product: { name: "Cup" } }, { product: { images: [] } },
      { setup: { name: "Presents" } }, { setup: { color: "#123456" } }, { setup: { logo: "" } }, { setup: { slug: "gifts-jo" } },
    ];
    for (const [i, x] of changes.entries()) {
      now.store = store(x);
      expect((await ask()).text, JSON.stringify(x)).toBe(`card ${i + 2}`);
    }
    now.store = store();
    expect((await ask()).text).toBe("card 1");
    expect((await ask("?p=1&lang=en")).text).toBe("card 10");
    expect((await ask("")).text).toBe("card 11");
  });

  it("a picture that was deleted, taken down or hidden is never sent from memory; other bytes under its id neither", async () => {
    await ask();
    now.live.delete(PIC);
    expect((await ask()).text).toBe("card 2");
    now.live.set(PIC, "other bytes");
    expect((await ask()).text).toBe("card 3");
    now.live.delete(LOGO);
    expect((await ask()).text).toBe("card 4");
  });

  it("a store that is suspended, closed or gone gets Bastah's card at once", async () => {
    await ask();
    for (const s of [store({}, "unavailable"), store({}, "paused"), store({}, "soon"), null]) {
      now.store = s;
      expect((await ask()).text).toBe("bastah");
    }
    now.store = store();
    expect((await ask()).text).toBe("card 1");
  });

  it("a picture that could not be read just now: the card is sent, but not kept here nor for long elsewhere", async () => {
    now.read = false;
    expect(await ask()).toEqual({ text: "card 1", cache: "public, max-age=60" });
    now.read = true;
    expect(await ask()).toEqual({ text: "card 2", cache: "public, max-age=3600, stale-while-revalidate=86400" });
    expect((await ask()).text).toBe("card 2");
  });
});
