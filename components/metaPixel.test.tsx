/* The dashboard's Meta Pixel page and the store's notice: what each state shows, and the ID's one rule. */
import { renderToStaticMarkup as draw } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LEGAL_DOCS } from "./legalContent";
import { pixelIdOf, typedPixelId } from "./metaPixel";
import { MetaPixelForm, pixelState } from "./MetaPixelForm";
import { cleanPlans, PLANS_DEFAULT } from "./plans";
import type { Choices, ConsentTool } from "./storefront/consent";
import { ConsentNotice, consentWords } from "./storefront/ConsentNotice";

vi.mock("./Prefs", () => ({ usePrefs: () => ({ lang: "en" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, replace() {} }), usePathname: () => "/apps/meta-pixel", useSearchParams: () => new URLSearchParams() }));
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
  const body = (allowed: boolean, id: string, more: { on?: boolean; live?: boolean } = {}) => draw(<MetaPixelForm lang={lang} state={{ is: "ready", allowed, from: "growth", id, on: true, live: true, ...more }} onRetry={none} onSaved={none} />);

  it("the page: the box and its steps, or the lock; an ID saved before can still be removed", () => {
    const open = body(true, "");
    expect(open).toContain('id="pixel-id"');
    expect(open).toContain("business.facebook.com/events_manager2");
    /* an advertising tool: his own privacy policy must say it, and where that is */
    expect(open).toContain({ en: "privacy policy must say that you use it", ar: "يجب أن تذكر سياسة الخصوصية في متجرك" }[lang]);
    expect(open).toContain('href="/pages"');
    const locked = body(false, "");
    expect(locked).toContain('href="/settings/plan?plan=growth"');
    expect(locked).not.toContain('id="pixel-id"');
    const kept = body(false, ID);
    expect(kept).toContain(`value="${ID}"`);
    expect(kept).toContain(lang === "ar" ? "إزالة" : "Remove");
    expect(kept).not.toContain("events_manager2");
    for (const html of [open, locked, kept]) expect(html).not.toMatch(/[\u2013\u2014]/);
    /* the footer's link by the name it has in the store */
    expect(open).toContain({ en: `“${consentWords.en.label}”`, ar: `«${consentWords.ar.label}»` }[lang]);
    /* the policies start empty: he is told to turn one on */
    expect(open).toContain({ en: "turn on “Use automated policy”", ar: "فشغّل «استخدم السياسة التلقائية»" }[lang]);
  });

  it("his switch: only with an ID and a plan that has it; off, or paused in Diwan, is said and never looks like it works", () => {
    const works = { en: "Working in your store", ar: "يعمل في متجرك" }[lang];
    expect(body(true, ID)).toContain(works);
    expect(body(true, ID)).toContain('aria-labelledby="pixel-switch"');
    expect(body(true, "")).not.toContain("pixel-switch");
    expect(body(false, ID)).not.toContain("pixel-switch");
    for (const [more, said] of [[{ on: false }, { en: "Your store sends Meta nothing", ar: "لا يرسل متجرك أي شيء إلى ميتا" }], [{ live: false }, { en: "Bastah has paused Meta Pixel", ar: "أوقفت بسطة بكسل ميتا" }]] as const) {
      expect(body(true, ID, more)).toContain(said[lang]);
      expect(body(true, ID, more)).not.toContain(works);
    }
    expect(body(true, "", { live: false })).toContain({ en: "Bastah has paused", ar: "أوقفت بسطة" }[lang]);
  });

  it("the notice: one line that names Meta as advertising, with Modify and Accept, and a switch of its own that starts on", () => {
    const seat = (asking: ConsentTool[], more: { again?: boolean; choices?: Choices } = {}) =>
      draw(<ConsentNotice lang={lang} above={false} seat={{ asking, again: false, choices: Object.fromEntries(asking.map((t) => [t, null])), answer: none, close: none, ...more }} />);
    const w = consentWords[lang], { advertising, analytics } = w.tools;
    expect(advertising.name).toContain({ en: "for advertising", ar: "لأغراض إعلانية" }[lang]);
    expect(advertising.use).toContain({ en: "for advertising", ar: "للإعلانات" }[lang]);
    const both = seat(["analytics", "advertising"]);
    expect([both.includes(analytics.use), both.includes(advertising.use)]).toEqual([true, true]);
    /* Google Analytics answered before: only Meta is asked about */
    const html = seat(["advertising"], { choices: { analytics: "yes", advertising: null } });
    expect([html.includes(analytics.use), html.includes(advertising.use)]).toEqual([false, true]);
    expect((html.match(/<button.*?<\/button>/g) ?? []).map((b) => b.replace(/<[^>]+>/g, ""))).toEqual([w.modify, w.yes]);
    const on = (choices: Choices) => [...seat(["analytics", "advertising"], { again: true, choices }).matchAll(/role="switch" aria-checked="(\w+)"/g)].map((m) => m[1]);
    expect(on({ analytics: null, advertising: null })).toEqual(["true", "true"]);
    expect(on({ analytics: "yes", advertising: "no" })).toEqual(["true", "false"]);
    expect(both + html).not.toMatch(/[\u2013\u2014]/);
  });

  it("the privacy policy names Meta, and no longer says there are no such cookies at all", () => {
    const text = JSON.stringify(LEGAL_DOCS.privacy.sections.map((s) => s.body.flatMap((b) => ("list" in b ? b.list : [b])).map((b) => b[lang])));
    expect(text).toContain("_fbp");
    expect(text).toContain(consentWords[lang].label);
    /* the buttons by the names they have */
    for (const old of ["“Allow”", "“Decline”", "“Refuse”", "“Privacy choices”", "«السماح»", "«رفض»", "«خيارات الخصوصية»"]) expect(text).not.toContain(old);
    expect(text).not.toContain({ en: "There are no advertising or analytics cookies", ar: "لا توجد ملفات تعريف ارتباط إعلانية" }[lang]);
  });
});

it("an answer the page can't read is a failure, never an empty box", () => {
  expect(pixelState(null).is).toBe("failed");
  expect(pixelState({ status: 200, data: { result: "error" } }).is).toBe("failed");
  expect(pixelState({ status: 200, data: { result: "ok", allowed: true, from: null, id: ID, on: false, live: true } })).toEqual({ is: "ready", allowed: true, from: null, id: ID, on: false, live: true });
});
