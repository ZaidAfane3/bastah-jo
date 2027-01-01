/* Diwan's settings page as staff see it: the switches the owner kept and no other (29 Dec 2026), every card closed and
   still whole, in both languages. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DIWAN_SWITCHES, SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const now = vi.hoisted(() => ({ lang: "en", data: null as unknown }));
vi.mock("@/components/Prefs", async (real) => ({ ...(await real<object>()), usePrefs: () => ({ lang: now.lang }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/diwan/settings", useParams: () => ({}), useRouter: () => ({ replace: () => {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/diwan/ui", async (real) => ({
  ...(await real<object>()),
  useApi: (url: string) => ({ data: url === "/api/diwan/settings" ? now.data : null, error: null, loading: false, reload: () => {}, follow: () => {} }),
}));

const page = async (change: object = {}) => {
  const saved = { ...SETTING_DEFAULTS, plan_cliq: { cliq: "BASTAH", name: "Bastah" }, ...change };
  const settings = Object.fromEntries(Object.entries(saved).map(([k, value]) => [k, { value, saved: false, updatedAt: null, by: null }]));
  now.data = { settings, template: null, legal: { owner: true, hasPassword: true }, whatsapp: true, photoKey: true };
  return renderToStaticMarkup(createElement((await import("./page")).default));
};
const cards = (html: string) => [...html.matchAll(/<button[^>]*data-fold[^>]*aria-expanded="(true|false)"[^>]*aria-controls="([\w-]+)-body"[^>]*>([\s\S]*?)<\/button>/g)].map(([, open, id, head]) => ({ id, open: open === "true", head: head.replace(/<[^>]+>/g, " ") }));

beforeEach(() => void (now.lang = "en"));

describe("Diwan's settings page", () => {
  it("has the eleven switches and no other", async () => {
    const names = [...(await page()).matchAll(/role="switch"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(names.sort()).toEqual(["2-step codes by WhatsApp", "Card", "Cash on delivery", "CliQ", "Connect your own domain", "Diwan in Claude", "Google Analytics in stores", "Import from Instagram", "Improve photo", "Meta Pixel", "Waitlist mode"].sort());
    expect(names).toHaveLength(DIWAN_SWITCHES.length);
  });

  it("starts with every card closed, each with its boxes on the page, its state in a word and an id of its own", async () => {
    const html = await page({ custom_domains: { on: false } });
    const list = cards(html);
    expect(list.filter((c) => c.open)).toEqual([]);
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    expect(list.length).toBe((html.match(/data-fold/g) ?? []).length);
    /* the Plans page's link leads to it */
    expect(list.map((c) => c.id)).toContain("plans");
    const head = (id: string) => list.find((c) => c.id === id)?.head;
    expect([head("own-domain"), head("instagram"), head("payments")]).toEqual([expect.stringContaining(" Off "), expect.stringContaining(" On "), expect.stringContaining("2 of 3 on")]);
  });

  it("says «On» in green, and «Off» in grey", async () => {
    const html = await page({ custom_domains: { on: false } });
    const pill = (id: string) => html.match(new RegExp(`aria-controls="${id}-body"[\\s\\S]*?<span class="([^"]*)">(On|Off)</span>`))?.slice(1);
    expect(pill("instagram")).toEqual([expect.stringContaining("bg-dk-good-tint"), "On"]);
    expect(pill("own-domain")).toEqual([expect.stringContaining("bg-dk-soft"), "Off"]);
  });

  it("support with no way to reach it starts open and says so", async () => {
    const list = cards(await page({ support_contact: { phone: "", whatsapp: "", email: "" } }));
    expect(list.filter((c) => c.open).map((c) => c.id)).toEqual(["support"]);
    expect(list.find((c) => c.open)?.head).toContain("Needs filling in");
  });

  it("with no CliQ name for the plans and themes, its card starts open and says so", async () => {
    const list = cards(await page({ plan_cliq: SETTING_DEFAULTS.plan_cliq }));
    expect(list.filter((c) => c.open).map((c) => c.id)).toEqual(["plans-paid-to"]);
    expect(list.find((c) => c.open)?.head).toContain("Needs filling in");
  });

  it("is in Arabic too, with no long dash", async () => {
    now.lang = "ar";
    const html = await page();
    for (const w of ["الدفع والباقات", "المتاجر", "دخول التجار", "الدعم", "فريق Diwan", "الشؤون القانونية"]) expect(html).toContain(`>${w}</h2>`);
    expect(html.replace(/<[^>]+>/g, "")).not.toMatch(/[\u2013\u2014]/);
  });
});
