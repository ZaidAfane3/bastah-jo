/* The website's visitor numbers (server/siteVisits.ts): where a visit came from, the device, and what a click's target
   is called. The rows in the database: server/siteVisits.pg.test.ts. */
import { describe, expect, it } from "vitest";
import { clickTarget, deviceOfWidth, isStartFree, SITE_SOURCES } from "@/components/site/siteVisitRules";
import { siteSource } from "./siteVisits";

describe("the website's visitors", () => {
  it("names where a visit came from, AI apps included", () => {
    expect(siteSource("", "")).toBe("direct");
    expect(siteSource("www.google.com", "")).toBe("google");
    expect(siteSource("www.google.jo", "")).toBe("google");
    expect(siteSource("gemini.google.com", "")).toBe("gemini");
    expect(siteSource("chatgpt.com", "")).toBe("chatgpt");
    expect(siteSource("", "chatgpt.com")).toBe("chatgpt");
    expect(siteSource("www.perplexity.ai", "")).toBe("perplexity");
    expect(siteSource("claude.ai", "")).toBe("claude");
    expect(siteSource("l.instagram.com", "")).toBe("instagram");
    expect(siteSource("t.co", "")).toBe("x");
    expect(siteSource("www.bing.com", "")).toBe("bing");
    expect(siteSource("example.com", "")).toBe("other");
    expect(siteSource("bad host!", "")).toBe("other");
    expect(siteSource("www.google.com", "", "email")).toBe("email");
    for (const s of ["", "chatgpt.com", "t.co", "x.y"]) expect(SITE_SOURCES).toContain(siteSource(s, ""));
  });

  it("tells phones, tablets and computers apart by the window's width", () => {
    expect(deviceOfWidth(390)).toBe("phone");
    expect(deviceOfWidth(820)).toBe("tablet");
    expect(deviceOfWidth(1440)).toBe("desktop");
  });

  it("names a click's target without any query or another site's page", () => {
    const here = "https://bastah.co/pricing";
    expect(clickTarget("/signup", null, here)).toBe("/signup");
    expect(clickTarget("/signup?tab=login&x=1", null, here)).toBe("/signup?tab=login");
    expect(clickTarget("/blog/x?utm_source=a", null, here)).toBe("/blog/x");
    expect(clickTarget("https://instagram.com/bastah/private?id=1", null, here)).toBe("instagram.com");
    expect(clickTarget(null, "  Show   more ", here)).toBe("Show more");
    expect(clickTarget(null, "a".repeat(90), here)).toHaveLength(60);
    expect(isStartFree("/signup")).toBe(true);
    expect(isStartFree("/signup?tab=login")).toBe(false);
  });
});
