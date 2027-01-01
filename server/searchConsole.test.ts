import { generateKeyPairSync, createVerify } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pacificDay } from "@/components/jordanTime";
import { forgetSearchConsole, searchConsoleReady, searchPath, searchReport, tokenAsk } from "./searchConsole";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const KEY = JSON.stringify({ type: "service_account", client_email: "reader@bastah.iam.gserviceaccount.com", private_key: pem });

type Call = { url: string; body: string; auth: string };
function fakeGoogle(answer: (c: Call) => { status: number; json: unknown }) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const c = { url: String(url), body: String(init.body ?? ""), auth: String((init.headers as Record<string, string>)?.Authorization ?? "") };
      calls.push(c);
      const a = answer(c);
      return new Response(JSON.stringify(a.json), { status: a.status, headers: { "Content-Type": "application/json" } });
    }),
  );
  return calls;
}

beforeEach(() => {
  forgetSearchConsole();
  vi.stubEnv("GOOGLE_SEARCH_CONSOLE_KEY", KEY);
  vi.stubEnv("GOOGLE_SEARCH_CONSOLE_SITE", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Google Search Console", () => {
  it("is off without a usable key, and says so without calling Google", async () => {
    const calls = fakeGoogle(() => ({ status: 500, json: {} }));
    vi.stubEnv("GOOGLE_SEARCH_CONSOLE_KEY", "");
    expect(searchConsoleReady()).toBe(false);
    expect(await searchReport(30)).toEqual({ ready: false });
    vi.stubEnv("GOOGLE_SEARCH_CONSOLE_KEY", "{not json");
    expect(await searchReport(30)).toEqual({ ready: false });
    expect(calls).toHaveLength(0);
  });

  it("signs its token request with the service account's key (RS256, read-only, an hour)", () => {
    const jwt = tokenAsk({ email: "reader@x.iam.gserviceaccount.com", pem }, 1_000_000);
    const [h, c, sig] = jwt.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(c, "base64url").toString())).toEqual({
      iss: "reader@x.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: 1_000_000,
      exp: 1_003_600,
    });
    const v = createVerify("RSA-SHA256");
    v.update(`${h}.${c}`);
    expect(v.verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
  });

  it("reads the period and the one before, by day, search, page, country and device, and keeps the answer", async () => {
    const now = new Date("2027-01-20T12:00:00Z");
    const calls = fakeGoogle((c) => {
      if (c.url.startsWith("https://oauth2.googleapis.com/token")) return { status: 200, json: { access_token: "tok", expires_in: 3600 } };
      const ask = JSON.parse(c.body);
      const dim = ask.dimensions?.[0];
      if (!dim) return { status: 200, json: { rows: [{ clicks: ask.startDate === "2027-01-11" ? 30 : 20, impressions: 900, ctr: 0.0333, position: 7.26 }] } };
      if (dim === "page") return { status: 200, json: { rows: [{ keys: ["https://bastah.co/en/pricing"], clicks: 5, impressions: 80, ctr: 0.0625, position: 4.5 }] } };
      if (dim === "device") return { status: 200, json: { rows: [{ keys: ["MOBILE"], clicks: 20, impressions: 600, ctr: 0.03, position: 8 }] } };
      return { status: 200, json: { rows: [{ keys: [dim === "date" ? "2027-01-12" : dim === "country" ? "jor" : "متجر الكتروني"], clicks: 4, impressions: 50, ctr: 0.08, position: 3 }] } };
    });
    const r = await searchReport(7, now);
    if (!r.ready || r.problem) throw new Error("no report");
    expect(r.from).toBe("2027-01-11");
    expect(r.to).toBe("2027-01-17");
    expect(r.totals).toEqual({ clicks: 30, impressions: 900, ctr: 3.3, position: 7.3 });
    expect(r.before.clicks).toBe(20);
    expect(r.pages[0].key).toBe("/en/pricing");
    expect(r.devices[0].key).toBe("mobile");
    expect(r.countries[0].key).toBe("jor");
    expect(r.queries[0]).toMatchObject({ key: "متجر الكتروني", clicks: 4, ctr: 8 });
    const api = calls.filter((c) => c.url.includes("/searchAnalytics/query"));
    expect(api).toHaveLength(7);
    expect(api[0].url).toBe("https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Abastah.co/searchAnalytics/query");
    expect(api.every((c) => c.auth === "Bearer tok")).toBe(true);
    expect(calls.filter((c) => c.url.includes("oauth2")).length).toBe(1);
    const before = api.map((c) => JSON.parse(c.body)).find((b) => b.startDate === "2027-01-04");
    expect(before).toMatchObject({ endDate: "2027-01-10", type: "web", dataState: "final" });

    await searchReport(7, now);
    expect(calls.filter((c) => c.url.includes("/searchAnalytics/query"))).toHaveLength(7);
  });

  it("tells a refusal (no access) from Google being away, and never throws", async () => {
    fakeGoogle((c) => (c.url.includes("oauth2") ? { status: 200, json: { access_token: "tok", expires_in: 3600 } } : { status: 403, json: { error: { message: "User does not have sufficient permission" } } }));
    expect(await searchReport(30)).toEqual({ ready: true, problem: "access", said: "403 User does not have sufficient permission" });
    forgetSearchConsole();
    fakeGoogle(() => ({ status: 503, json: {} }));
    expect(await searchReport(30)).toMatchObject({ ready: true, problem: "busy" });
    forgetSearchConsole();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect(await searchReport(30)).toEqual({ ready: true, problem: "busy", said: "Google could not be reached" });
  });

  it("counts days as Google does (Pacific time) and shows bastah.co pages by their path", () => {
    expect(pacificDay(new Date("2027-01-20T05:00:00Z"))).toBe("2027-01-19");
    expect(pacificDay(new Date("2027-01-20T12:00:00Z"), 3)).toBe("2027-01-17");
    expect(searchPath("https://bastah.co/")).toBe("/");
    expect(searchPath("https://www.bastah.co/blog/x?a=1")).toBe("/blog/x?a=1");
    expect(searchPath("https://evil.co/bastah.co")).toBe("https://evil.co/bastah.co");
  });
});
