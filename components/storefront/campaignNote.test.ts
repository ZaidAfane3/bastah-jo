/* The campaign a visitor's browser remembers for 7 days (campaignNote.ts), and what a visit says of it (sendVisit.ts) */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendVisit } from "../sendVisit";
import { campaignNow, noteCampaign } from "./campaignNote";

const [A, B] = ["cab23cd45", "cxy67zw89"];
const T = 1_800_000_000_000;
const MIN = 60_000;
const DAY = 86_400_000;
let n = 0;
let slug = "";
let kept: Map<string, string>;
const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
const blocked = () => {
  throw new Error("blocked");
};

beforeEach(() => {
  kept = new Map();
  slug = `shop-${++n}`;
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", storage);
});
afterEach(() => vi.unstubAllGlobals());

describe("the campaign a browser remembers", () => {
  it("is the last link opened, for 7 days, in that store alone", () => {
    expect(campaignNow(slug, T)).toBeUndefined();
    expect(noteCampaign(slug, A, "instagram", T)).toBe("new");
    expect(campaignNow(slug, T + 7 * DAY - 1)).toEqual({ code: A, utm: "instagram" });
    expect(campaignNow("another-shop", T)).toBeUndefined();
    expect(noteCampaign(slug, B, "tiktok", T + DAY)).toBe("new");
    expect(campaignNow(slug, T + 7 * DAY)).toEqual({ code: B, utm: "tiktok" });
    expect(campaignNow(slug, T + 8 * DAY)).toBeUndefined();
    expect(kept.size).toBe(0);
  });
  it("other pages, and a return without the link, neither lose it nor make it last longer", () => {
    noteCampaign(slug, A, "instagram", T);
    expect(noteCampaign(slug, null, "", T + 6 * DAY)).toBeNull();
    expect(campaignNow(slug, T + 7 * DAY - 1)?.code).toBe(A);
    expect(campaignNow(slug, T + 7 * DAY)).toBeUndefined();
  });
  it("a reload is the same visit; the link opened after half an hour away is a new one", () => {
    noteCampaign(slug, A, "instagram", T);
    expect(noteCampaign(slug, A, "instagram", T + 5 * MIN)).toBe("same");
    noteCampaign(slug, null, "", T + 25 * MIN);
    expect(noteCampaign(slug, A, "instagram", T + 40 * MIN)).toBe("same");
    expect(noteCampaign(slug, A, "instagram", T + 71 * MIN)).toBe("new");
  });
  it("a browser that keeps nothing: remembered until the page closes, and the server counts the visit", () => {
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(noteCampaign(slug, A, "instagram", T)).toBe("unsure");
    expect(campaignNow(slug, T + MIN)?.code).toBe(A);
  });
  it.each(["not json", "5", "null", '{"code":5}', '{"code":"cab23cd45","utm":"x","at":"y","seen":1}'])("something else kept there is no campaign: %s", (v) => {
    kept.set(`bastah-campaign:${slug}`, v);
    expect(campaignNow(slug, T)).toBeUndefined();
  });
});

describe("a visit's beacon", () => {
  const open = async (search: string) => {
    const sent: Blob[] = [];
    vi.stubGlobal("window", { location: { hostname: "bastah.co", search }, setTimeout: (f: () => void) => f() });
    vi.stubGlobal("document", { referrer: "", readyState: "complete" });
    vi.stubGlobal("navigator", { sendBeacon: (_: string, b: Blob) => !!sent.push(b) });
    sendVisit(slug, "home");
    return JSON.parse(await sent[0].text());
  };
  it("says the link was opened, once, and never on a reload", async () => {
    const link = `?utm_source=instagram&utm_campaign=${A}`;
    expect(await open(link)).toEqual({ kind: "home", utm: "instagram", campaign: A, opened: true });
    expect(await open(link)).toEqual({ kind: "home", utm: "instagram" });
    expect(await open("")).toEqual({ kind: "home" });
    expect(campaignNow(slug)?.code).toBe(A);
  });
});
