/* What happens after the free orders: the same sentence on Pricing, the FAQ, their structured data, llms.txt and SKILL.md,
   in both languages and without scripts, with the number staff set in Diwan (owner, 1 Jan 2027). */
import { readFileSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, expect, it, vi } from "vitest";
import { GET as llms } from "@/app/api/llms/route";
import { PUT } from "@/app/api/diwan/settings/route";
import { GET as skill } from "@/app/SKILL.md/route";
import ArHome from "@/app/page";
import EnHome from "@/app/en/page";
import ArFaq from "@/app/faq/page";
import EnFaq from "@/app/en/faq/page";
import ArPricing from "@/app/pricing/page";
import EnPricing from "@/app/en/pricing/page";
import { PLANS_DEFAULT } from "@/components/plans";
import { PrefsProvider } from "@/components/Prefs";
import { withPlanFacts } from "./planFacts";
import { AFTER_FREE, AFTER_FREE_Q, freeOrdersText } from "./freeOrders";

const diwan = vi.hoisted(() => ({ freeOrders: 5, down: false }));
vi.mock("@/server/settings", () => ({
  readSetting: async (key: string) => {
    if (diwan.down) throw new Error("no database");
    return key === "plans" ? { ...PLANS_DEFAULT, freeOrders: diwan.freeOrders } : { email: "", phone: "", whatsapp: "", hours: { en: "", ar: "" } };
  },
}));
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/server/staff", () => ({ staffRoute: (_section: string, run: unknown) => run, audit: async () => {} }));
vi.mock("@/server/tickets", () => ({ inTransaction: (run: (c: unknown) => unknown) => Promise.resolve(run({ query: async () => ({ rows: [] }) })) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
beforeEach(() => void Object.assign(diwan, { freeOrders: 5, down: false }));

const html = async (Page: ComponentType) => new Response((await prerender(createElement(PrefsProvider, null, createElement(Page)))).prelude).text();
const ld = (h: string) => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(h)?.[1] ?? "{}");
const PAGES = [["ar", ArPricing, "pricing"], ["en", EnPricing, "pricing"], ["ar", ArFaq, "faq"], ["en", EnFaq, "faq"]] as const;

/** these pages, llms.txt and SKILL.md, one after another (the stand-in for the settings is missed when they load together) */
const texts = async (pages: ComponentType[]) => {
  const out: string[] = [];
  for (const p of pages) out.push(await html(p));
  return [...out, await (await llms()).text(), await (await skill()).text()];
};

it.each(PAGES)("the %s page %#: the question, its answer and the same in its structured data, before any script", async (lang, page, name) => {
  for (const n of [5, 7]) {
    diwan.freeOrders = n;
    const h = await html(page);
    const [q, a] = [AFTER_FREE_Q.q[lang], AFTER_FREE[lang]].map((t) => freeOrdersText(t, n));
    const words = h.replace(/<script.*?<\/script>/g, "");
    expect(words.split(q)).toHaveLength(2);
    /* on Pricing under the plans too */
    expect(words.split(a)).toHaveLength(name === "pricing" ? 3 : 2);
    const data = ld(h);
    expect(data["@type"]).toBe("FAQPage");
    expect(data.mainEntity).toContainEqual({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } });
    /* every question in the data is on the page, in order */
    const shown = [...words.matchAll(/<summary>(.*?)<svg/g)].map((m) => m[1].replaceAll("&#x27;", "'").replaceAll("&quot;", '"'));
    expect(data.mainEntity.map((x: { name: string }) => x.name)).toEqual(shown);
  }
});

it("llms.txt and SKILL.md say it in both languages, with Diwan's number", async () => {
  for (const n of [5, 12]) {
    diwan.freeOrders = n;
    for (const get of [llms, skill]) {
      const text = await (await get()).text();
      for (const l of ["ar", "en"] as const) expect(text).toContain(freeOrdersText(AFTER_FREE[l], n));
    }
  }
  expect((await llms()).headers.get("content-type")).toBe("text/plain; charset=utf-8");
  /* the settings can't be read for a moment: the last ones, not the code's */
  diwan.down = true;
  expect(await (await llms()).text()).toBe(freeOrdersText(withPlanFacts(readFileSync("public/llms.txt", "utf8"), PLANS_DEFAULT), 12));
});

it("no page keeps the old number when staff change it", async () => {
  diwan.freeOrders = 7;
  const all = await texts([ArHome, EnHome, ...PAGES.map((p) => p[1])]);
  for (const t of all) {
    expect(t.match(/.{0,20}\b5 (free )?orders.{0,20}|.{0,20}(?<!\d)5 طلبات.{0,20}|الخمسة المجانية/g) ?? []).toEqual([]);
    expect(t).toMatch(/7 (free )?orders|7 طلبات/);
  }
});

it("says nothing of the days a merchant has to choose", async () => {
  const all = await texts(PAGES.map((p) => p[1]));
  for (const t of all) expect(t).not.toMatch(/\b(3|three) days|3 أيام|ثلاثة أيام/i);
});

it("is right for other numbers", () => {
  const at = (n: number) => [AFTER_FREE_Q.q.en, AFTER_FREE.en, AFTER_FREE_Q.q.ar, AFTER_FREE.ar].map((t) => freeOrdersText(t, n).split(/(?<=[.?؟])/)[0]);
  expect(at(1)).toEqual(["What happens after the free order?", "Your first order is free.", "ماذا يحدث بعد الطلب المجاني؟", "أول طلب مجاني."]);
  expect(at(2)).toEqual(["What happens after the 2 free orders?", "Your first 2 orders are free.", "ماذا يحدث بعد الطلبين المجانيين؟", "أول طلبين مجانيان."]);
  expect(at(10)).toEqual(["What happens after the 10 free orders?", "Your first 10 orders are free.", "ماذا يحدث بعد الطلبات العشرة المجانية؟", "أول 10 طلبات مجانية."]);
  expect(at(20)).toEqual(["What happens after the 20 free orders?", "Your first 20 orders are free.", "ماذا يحدث بعد الطلبات المجانية؟", "أول 20 طلبًا مجانية."]);
  expect(at(100)[3]).toBe("أول 100 طلب مجانية.");
  expect(at(105)[2]).toBe("ماذا يحدث بعد الطلبات المجانية؟");
});

it("the pages are drawn again at once when staff change it", async () => {
  const req = new Request("http://localhost/api/diwan/settings", {
    method: "PUT",
    headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" },
    body: JSON.stringify({ key: "plans", value: { ...PLANS_DEFAULT, freeOrders: 7 }, was: PLANS_DEFAULT }),
  });
  expect((await (PUT as unknown as (r: Request, me: { id: string; role: string }) => Promise<Response>)(req, { id: "1", role: "owner" })).status).toBe(200);
  const made = revalidatePath.mock.calls.map(([p]) => p);
  for (const p of ["/", "/en", "/faq", "/en/faq", "/pricing", "/en/pricing"]) expect(made).toContain(p);
});
