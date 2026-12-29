import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { emailLabelled, withoutLabels } from "./emailLabels";
import type { AnalyticsReady } from "./GoogleAnalyticsForm";
import { gaIdOf, gaIdProblem, typedGaId } from "./googleAnalytics";

vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
const { analyticsState, analyticsWorks, GoogleAnalyticsForm } = await import("./GoogleAnalyticsForm");

const ID = "G-AB12CD34EF";

describe("the Measurement ID", () => {
  it("is taken as people paste it, and nothing but an ID is", () => {
    for (const x of [ID, ` ${ID} `, "g-ab12cd34ef", "G-AB12 CD34EF", "G–AB12CD34EF", "\u200eG-AB12CD34EF", "G-AB١٢CD٣٤EF"]) expect(gaIdOf(typedGaId(x)), x).toBe(ID);
    const why = (x: string) => gaIdProblem(typedGaId(x));
    expect(why(ID)).toBeNull();
    for (const code of [`<script async src="https://www.googletagmanager.com/gtag/js?id=${ID}"></script>`, `gtag('config', '${ID}');`, `https://x.test/?id=${ID}`]) expect([gaIdOf(typedGaId(code)), why(code)]).toEqual([null, "code"]);
    for (const other of ["UA-1234567-1", "GTM-ABC1234", "GT-ABC1234", "AW-123456789", "1234567890"]) expect(why(other)).toBe("other");
    for (const bad of ["", "G-", "G-123", "hello"]) expect(why(bad)).toBe("bad");
    for (const x of [null, 5, [ID], { id: ID }, `${ID}\n`, `${ID}'`]) expect(gaIdOf(x)).toBeNull();
  });
});

describe("the merchant's form", () => {
  const ready: AnalyticsReady = { is: "ready", allowed: true, from: null, offered: true, id: ID, on: true };
  const html = (lang: "en" | "ar", s: Partial<AnalyticsReady> = {}) => renderToStaticMarkup(createElement(GoogleAnalyticsForm, { lang, state: { ...ready, ...s }, onRetry: () => {}, onSaved: () => {} }));

  it("says whether it works, and works only when it is on, in the plan, and on in Diwan", () => {
    expect(html("en")).toContain("Working in your store");
    expect(html("en", { on: false })).toContain("Nothing goes to Google");
    expect(html("en", { allowed: false, from: "growth" })).toContain("until your plan has Google Analytics");
    expect(html("en", { offered: false })).toContain("paused in all Bastah stores");
    /* no ID and no way to add one: no box */
    for (const s of [{ allowed: false }, { offered: false }]) expect(html("en", { ...s, id: "", on: false })).not.toContain('id="ga-id"');
    expect(analyticsWorks(ready)).toBe(true);
    for (const s of [{ on: false }, { allowed: false }, { offered: false }]) expect(analyticsWorks({ ...ready, ...s })).toBe(false);
    for (const lang of ["en", "ar"] as const) expect(html(lang)).not.toMatch(/[\u2013\u2014]/);
  });

  it("reads the server's answer, and never shows an ID that is not one", () => {
    const said = (data: object) => analyticsState({ status: 200, data } as never);
    expect(said({ result: "ok", allowed: true, from: null, offered: true, id: ID, on: true })).toEqual(ready);
    expect(said({ result: "ok", allowed: true, offered: true, id: "<b>", on: true })).toMatchObject({ id: "", on: false });
    expect(analyticsState(null as never).is).toBe("failed");
  });
});

describe("the campaign labels of the emails' links", () => {
  it("are added beside what the link has, and a link the merchant labelled himself stays as it is", () => {
    expect(emailLabelled("https://bastah.co/shop?cart=9-ab", "cart-reminder")).toBe("https://bastah.co/shop?cart=9-ab&utm_source=bastah&utm_medium=email&utm_campaign=cart-reminder");
    expect(emailLabelled("https://bastah.co/shop?p=3#x", "e12")).toBe("https://bastah.co/shop?p=3&utm_source=bastah&utm_medium=email&utm_campaign=e12#x");
    const own = "https://bastah.co/shop?utm_campaign=eid";
    expect([emailLabelled(own, "e12"), emailLabelled("", "e12")]).toEqual([own, ""]);
  });

  it("a page is passed on without the labels of the email it was opened from, or its private code", () => {
    const sent = emailLabelled("https://bastah.co/shop?p=5&lang=en", "back-in-stock");
    expect(sent).toContain("utm_medium=email");
    expect(withoutLabels(`${sent}&cart=12-SECRET#top`)).toBe("https://bastah.co/shop?p=5&lang=en#top");
  });
});
