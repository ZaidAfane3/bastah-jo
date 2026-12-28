/* The dashboard's Meta Pixel page and the store's notice: what each state shows, and the ID's one rule. */
import { renderToStaticMarkup as draw } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LEGAL_DOCS } from "./legalContent";
import { pixelIdOf, typedPixelId } from "./metaPixel";
import { PixelBody, pixelState } from "./MetaPixelPage";
import { cleanPlans, PLANS_DEFAULT } from "./plans";
import { PixelNotice, pixelWords } from "./storefront/PixelNotice";

vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, replace() {} }), usePathname: () => "/marketing/meta-pixel", useSearchParams: () => new URLSearchParams() }));
const ID = "123456789012345";
const none = () => {};

it("an ID is 10 to 20 digits and nothing else", () => {
  for (const ok of ["1234567890", ID, "1".repeat(20)]) expect(pixelIdOf(ok)).toBe(ok);
  for (const no of ["", "123456789", "1".repeat(21), "12345 67890", "1234567890a", "<script>", "١٢٣٤٥٦٧٨٩٠", 1234567890, null, undefined, [ID]]) expect(pixelIdOf(no)).toBeNull();
  expect(typedPixelId(" ١٢٣٤٥ 67890\n")).toBe("1234567890");
});

it("a plans setting saved before Meta Pixel existed keeps the rest and gets its default", () => {
  const { metaPixel: _new, ...features } = PLANS_DEFAULT.features;
  expect(cleanPlans({ ...PLANS_DEFAULT, features: { ...features, instagram: "pro" } })?.features).toMatchObject({ metaPixel: "growth", instagram: "pro" });
  expect(cleanPlans({ ...PLANS_DEFAULT, features: { ...PLANS_DEFAULT.features, metaPixel: "gold" } })).toBeNull();
});

describe.each(["ar", "en"] as const)("%s", (lang) => {
  const body = (allowed: boolean, id: string) => draw(<PixelBody lang={lang} state={{ is: "ready", allowed, from: "growth", id }} onRetry={none} />);

  it("the page: the box and its steps, or the lock; an ID saved before can still be removed", () => {
    const open = body(true, "");
    expect(open).toContain('id="pixel-id"');
    expect(open).toContain("business.facebook.com/events_manager2");
    const locked = body(false, "");
    expect(locked).toContain("about=metaPixel");
    expect(locked).not.toContain('id="pixel-id"');
    const kept = body(false, ID);
    expect(kept).toContain(`value="${ID}"`);
    expect(kept).toContain(lang === "ar" ? "إزالة" : "Remove");
    expect(kept).not.toContain("events_manager2");
    for (const html of [open, locked, kept]) expect(html).not.toMatch(/[\u2013\u2014]/);
  });

  it("the notice: Allow and Decline look the same", () => {
    const html = draw(<PixelNotice lang={lang} chosen={null} above={false} onAnswer={none} />);
    const buttons = html.match(/<button.*?<\/button>/g) ?? [];
    expect(buttons.map((b) => b.replace(/<[^>]+>/g, ""))).toEqual([pixelWords[lang].yes, pixelWords[lang].no]);
    expect(new Set(buttons.map((b) => b.replace(/>[^<]*</, "><"))).size).toBe(1);
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });

  it("the privacy policy names Meta, and no longer says there are no such cookies at all", () => {
    const text = JSON.stringify(LEGAL_DOCS.privacy.sections.map((s) => s.body.flatMap((b) => ("list" in b ? b.list : [b])).map((b) => b[lang])));
    expect(text).toContain("_fbp");
    expect(text).toContain(pixelWords[lang].label);
    expect(text).not.toContain({ en: "There are no advertising or analytics cookies", ar: "لا توجد ملفات تعريف ارتباط إعلانية" }[lang]);
  });
});

it("an answer the page can't read is a failure, never an empty box", () => {
  expect(pixelState(null).is).toBe("failed");
  expect(pixelState({ status: 200, data: { result: "error" } }).is).toBe("failed");
  expect(pixelState({ status: 200, data: { result: "ok", allowed: true, from: null, id: ID } })).toEqual({ is: "ready", allowed: true, from: null, id: ID });
});
