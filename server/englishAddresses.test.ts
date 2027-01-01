/* Sign-up, the privacy policy and the terms have an English address of their own (/en/signup): the old one (?lang=en) is sent
   there for good, and a visitor sent to sign in lands on the form in his language. */
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { LANG_COOKIE } from "./lang";
import { dashboardNext, isNewSlug, isSignUpPage, isSitePage, pageAccess } from "@/components/safe";
import { twinPath } from "@/components/site/sitePages";
import { middleware } from "@/middleware";

const open = async (path: string, cookie = "") => {
  const r = await middleware(new NextRequest(`https://bastah.co${path}`, { headers: { host: "bastah.co", ...(cookie ? { cookie } : {}) } }));
  return { status: r.status, to: r.headers.get("location")?.replace("https://bastah.co", "") ?? null };
};

describe("the English address of sign-up, privacy and terms", () => {
  it.each([
    ["/signup?lang=en", "/en/signup"],
    ["/signup?lang=en&tab=login", "/en/signup?tab=login"],
    ["/signup?tab=login&lang=en&next=%2Fconnect%3Frequest%3Dabc%26x%3D1", "/en/signup?tab=login&next=%2Fconnect%3Frequest%3Dabc%26x%3D1"],
    ["/privacy?lang=en", "/en/privacy"],
    ["/your-store?lang=en", "/en/your-store"],
    ["/terms?lang=en&utm_source=x", "/en/terms?utm_source=x"],
  ])("%s goes to %s for good", async (from, to) => {
    expect(await open(from)).toEqual({ status: 301, to });
  });
  it.each(["/signup", "/signup?tab=login", "/signup?lang=ar", "/en/signup", "/en/signup?tab=login", "/en/privacy", "/en/terms", "/privacy", "/your-store", "/en/your-store"])("%s opens where it is", async (path) => {
    expect((await open(path)).to).toBeNull();
  });
  it("a page that needs signing in leads to the form in his language", async () => {
    const en = `${LANG_COOKIE}=en`;
    expect((await open("/orders")).to).toBe("/signup?tab=login&next=%2Forders");
    expect((await open("/orders", en)).to).toBe("/en/signup?tab=login&next=%2Forders");
    expect((await open("/demo", en)).to).toBe("/en/signup?next=demo");
    expect((await open("/demo?lang=en")).to).toBe("/en/signup?next=demo");
    expect((await open("/demo?lang=ar", en)).to).toBe("/signup?next=demo");
    /* an AI app asking to read his store: the request goes along, whole */
    const to = (await open("/connect?request=abc", en)).to!;
    expect(to.startsWith("/en/signup?")).toBe(true);
    expect(dashboardNext(new URL(to, "https://bastah.co").searchParams.get("next"))).toBe("/connect?request=abc");
  });
  it("is the sign-up page in both languages, and no store can take the name", () => {
    for (const p of ["/signup", "/en/signup", "/en/signup/"]) expect([isSignUpPage(p), isSitePage(p), pageAccess(p, "")]).toEqual([true, false, "anyone"]);
    for (const p of ["/signup-store", "/en/signups", "/ensignup"]) expect(isSignUpPage(p)).toBe(false);
    for (const p of ["/privacy", "/en/privacy", "/terms", "/en/terms", "/your-store", "/en/your-store"]) expect(isSitePage(p)).toBe(true);
    for (const name of ["en", "signup", "privacy", "terms", "your-store", "yourstore"]) expect(isNewSlug(name)).toBe(false);
  });
  it("each names the other", () => {
    for (const p of ["/signup", "/privacy", "/terms", "/your-store"]) expect([twinPath(p, "en"), twinPath(`/en${p}`, "ar")]).toEqual([`/en${p}`, p]);
  });
});
