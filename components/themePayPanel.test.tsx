/* Paying for a theme in the theme store's checkout (ThemePayPanel.tsx) in each state, in both languages, and what it makes
   of the server's answer (themePay.ts) */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { themeNameOf } from "./diwan/shopBits";
import { notificationLink, serverNotificationText } from "./notifications";
import { copy, PayPlanBody } from "./PayPlan";
import { samplePay } from "./planPayPage";
import { PrefsProvider } from "./Prefs";
import { THEME_NAMES } from "./themeNames";
import { askedThemeAmount, newThemePaid, payThemeHref, sampleThemePay, themeAnswerNotice, themeChanged, themeCheckout, themePayState, type ThemePayInfo, type ThemePayState, type ThemeRequest } from "./themePay";
import { ThemePay, ThemePayNotice, type ThemePaying } from "./ThemePayPanel";
import { findTheme, themes } from "./themes";
import { receiptWords, useReceipt, type ReceiptUpload } from "./TransferReceipt";

const tour = vi.hoisted(() => ({ on: false }));
vi.mock("./demoSandbox", async (real) => ({ ...(await real<object>()), demoActive: () => tour.on }));
vi.mock("next/navigation", () => ({ usePathname: () => "/themes", useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));

const none = () => {};
const lamma = { ...findTheme("lamma")!, price: 39 };
const NOTE = { en: "You get the theme within 5 to 60 minutes after you send the request.", ar: "تحصل على الثيم خلال 5 إلى 60 دقيقة من إرسال الطلب." };
const info = (more: Partial<ThemePayInfo> = {}): ThemePayInfo => ({ cliq: { cliq: "TESTNAME", name: "Test Holder" }, storeNumber: "10420", request: null, ...more });
const request = (more: Partial<ThemeRequest> = {}): ThemeRequest => ({ id: "7", theme: "lamma", amount: 39, reference: "REF-778", sentAt: "2026-12-28T09:00:00.000Z", status: "waiting", reason: "", receipt: null, ...more });
const ready = (more: Partial<ThemePayInfo> = {}): ThemePayState => ({ is: "ready", info: info(more) });
const paying = (state: ThemePayState, more: Partial<ThemePaying> = {}): ThemePaying => ({ state, local: false, first: new Map(), read: async () => {}, setRequest: none, ...more });
const draw = (lang: "ar" | "en", pay: ThemePaying, theme = lamma, typed = "", another: string | null = null, receipt: ThemeRequest["receipt"] = { id: "a", name: "transfer 1.jpg" }) =>
  renderToStaticMarkup(
    <PrefsProvider>
      <ThemePay {...{ lang, theme, pay }} tile={null} typed={typed} onType={none} up={{ receipt: receipt, busy: false, problem: "", pick: async () => {}, set: none }} onBusy={none} onPrice={none} onGone={none} onOwned={none} onSee={none} replaced={themeCheckout(pay.state, theme.id, theme.price, another).replaced} onAnother={none} onBack={none} />
    </PrefsProvider>,
  );
const notice = (lang: "ar" | "en", r: ThemeRequest | null, listed = true) => renderToStaticMarkup(<ThemePayNotice lang={lang} request={r} listed={listed} onOpen={none} />);
const LANGS = ["en", "ar"] as const;

describe("the checkout of a theme that costs something", () => {
  it.each(LANGS)("%s: where to send it, how much, the number's box, and when he gets it", (lang) => {
    const html = draw(lang, paying(ready()));
    for (const x of ["TESTNAME", "Test Holder", "10420", "39", NOTE[lang], lang === "ar" ? "دفعت" : "I&#x27;ve paid", lang === "ar" ? "رقم التحويل" : "Transfer number"]) expect(html).toContain(x);
    /* CliQ is the one that can be chosen; a card is for later */
    expect(html.match(/role="radio" aria-checked="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain(lang === "ar" ? "قريبًا" : "Coming soon");
  });

  it.each(LANGS)("%s: the receipt first: before it only the upload box, with no number, no button and no time", (lang) => {
    const later = [NOTE[lang], lang === "ar" ? "دفعت<" : "I&#x27;ve paid", lang === "ar" ? "رقم التحويل" : "Transfer number", "<footer"];
    const before = draw(lang, paying(ready()), lamma, "", null, null);
    for (const x of ["TESTNAME", 'type="file"', lang === "ar" ? "ارفع الإيصال" : "Upload the receipt"]) expect(before).toContain(x);
    for (const x of later) expect(before).not.toContain(x);
    const after = draw(lang, paying(ready()));
    for (const x of [...later, "transfer 1.jpg"]) expect(after).toContain(x);
    /* what changed since he first saw it is said before it too */
    expect(draw(lang, paying(ready(), { first: new Map([["lamma", { price: 30, cliq: "TESTNAME" }]]) }), lamma, "", null, null)).toMatch(/role="alert"/);
    expect(draw(lang, paying(ready({ request: request({ receipt: { id: "a", name: "transfer 1.jpg" } }) })))).toContain("transfer 1.jpg");
  });

  it.each(LANGS)("%s: a number longer than a transfer's is said as it is typed, and shown whole", (lang) => {
    const words = copy[lang].refBad;
    const long = "7".repeat(41);
    const html = draw(lang, paying(ready()), lamma, long);
    expect(html).toContain(`value="${long}"`);
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(words);
    expect(html).not.toMatch(/maxlength/i);
    expect(draw(lang, paying(ready()), lamma, "7".repeat(40))).not.toContain(words);
  });

  it.each(LANGS)("%s: waiting: the request, when he gets it, and another one in its place", (lang) => {
    const html = draw(lang, paying(ready({ request: request() })));
    for (const x of ["REF-778", NOTE[lang], lang === "ar" ? "بانتظار التأكيد" : "Waiting for confirmation", lang === "ar" ? "أرسل طلبًا آخر" : "Send another request"]) expect(html).toContain(x);
    expect(html).not.toContain("<input");
    /* the store's card and its notice say it too, in the same words */
    expect(notice(lang, request(), false)).toContain(NOTE[lang]);
    expect(notice(lang, request())).toBe("");
  });

  it.each(LANGS)("%s: another request: the form again, with the one it replaces and the way back to it", (lang) => {
    const at = (r: ThemeRequest, more: Partial<ThemePayInfo> = {}, theme = lamma) => draw(lang, paying(ready({ request: r, ...more })), theme, "", "7");
    const html = at(request());
    for (const x of ["<input", "REF-778", copy[lang].replaces.split("'")[0], copy[lang].back, "TESTNAME"]) expect(html).toContain(x);
    expect(html).not.toContain(copy[lang].another);
    /* the price moved since the request he replaces: said before he sends */
    expect(at(request({ amount: 30 }))).toContain(lang === "ar" ? "كان طلبك الأخير بمبلغ" : "Your last request was for");
    /* nowhere to send another to, or nothing to pay any more: the request, and no button for one */
    for (const gone of [at(request(), { cliq: { cliq: "", name: "" } }), at(request(), {}, { ...lamma, price: 0 })]) {
      expect(gone).toContain("REF-778");
      for (const x of ["<input", copy[lang].another]) expect(gone).not.toContain(x);
    }
  });

  it("offers no withdrawing in either language", () => {
    expect(readFileSync("components/ThemePayPanel.tsx", "utf8")).not.toMatch(/withdr|سحب|"DELETE"/i);
  });

  it.each(LANGS)("%s: not open yet: said, with nothing to send, no ticket and no time promised", (lang) => {
    const html = draw(lang, paying(ready({ cliq: { cliq: "", name: "" } })));
    expect(html).toContain(lang === "ar" ? "الدفع من هنا غير متاح بعد" : "Paying here isn&#x27;t open yet");
    for (const x of ["<input", "<a ", "/support", "راسل", "Write to", NOTE[lang]]) expect(html).not.toContain(x);
  });

  it.each(LANGS)("%s: refused: staff's reason, and the form again; another theme's request waits first", (lang) => {
    const refused = request({ status: "refused", reason: "No such transfer" });
    const html = draw(lang, paying(ready({ request: refused })));
    expect(html).toContain("No such transfer");
    expect(html).toContain("<input");
    expect(notice(lang, refused)).toContain("No such transfer");
    /* the reason is about its own theme only */
    expect(draw(lang, paying(ready({ request: { ...refused, theme: "atelier" } })))).not.toContain("No such transfer");
    const other = draw(lang, paying(ready({ request: request({ theme: "atelier" }) })));
    expect(other).toContain(findTheme("atelier")!.name[lang]);
    expect(other).not.toContain("<input");
  });

  it("the tour and a guest: a sample that names no CliQ account", () => {
    const html = draw("en", paying({ is: "ready", info: sampleThemePay() }, { local: true }));
    expect(html).toContain("This is a sample: nothing is sent.");
    expect(html).not.toContain(">sample<");
  });

  it("what changed since he first saw it is said, with what to do if he paid already", () => {
    const pay = (price: number, cliq = "TESTNAME") => paying(ready(), { first: new Map([["lamma", { price, cliq }]]) });
    expect(draw("en", pay(39))).not.toContain("write to support");
    expect(draw("en", pay(30))).toMatch(/The price of this theme is now .*39.*If you already sent the old amount/);
    expect(draw("en", pay(39, "OLDNAME"))).toContain("CliQ name changed");
    /* refused for the old price: said once */
    const html = draw("en", paying(ready({ request: request({ status: "refused", amount: 30 }) }), { first: new Map([["lamma", { price: 30, cliq: "TESTNAME" }]]) }));
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(html).toContain("Your last request was for");
  });

  it("no long dash in any state", () => {
    for (const lang of LANGS)
      for (const s of [ready(), ready({ request: request() }), ready({ request: request({ theme: "atelier" }) }), ready({ cliq: { cliq: "", name: "" } }), { is: "failed", said: null } as ThemePayState]) expect(draw(lang, paying(s))).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("the rules both sides share", () => {
  it("is ready only with the server's own answer", () => {
    expect(themePayState({ status: 200, data: { result: "ok", ...info() } }).is).toBe("ready");
    for (const r of [null, { status: 500, data: {} }, { status: 200, data: { result: "ok" } }]) expect(themePayState(r).is).toBe("failed");
  });
  it("prices are the same to the fils, and a change of either is told", () => {
    const now = { price: 39, cliq: "A" };
    expect(themeChanged(undefined, now)).toBeNull();
    expect(themeChanged({ price: 39.0001, cliq: "A" }, now)).toBeNull();
    expect(themeChanged({ price: 39.001, cliq: "A" }, now)).toBe("price");
    expect(themeChanged({ price: 30, cliq: "B" }, now)).toBe("cliq");
    expect(askedThemeAmount(request({ status: "refused", amount: 30 }), "lamma", 39)).toBe(30);
    expect(askedThemeAmount(request({ status: "refused", amount: 30 }), "atelier", 39)).toBeNull();
    /* waiting: he is about to replace it */
    expect(askedThemeAmount(request({ amount: 30 }), "lamma", 39)).toBe(30);
    expect(askedThemeAmount(request({ status: "received", amount: 30 }), "lamma", 39)).toBeNull();
  });
  it("reads again only for an answer to the request that waits", () => {
    const at = Date.parse(request().sentAt);
    const said = { id: "s:9", kind: "themePaid", at: at + 1 };
    expect(themeAnswerNotice([{ id: "s:10", kind: "paymentReceived", at: at + 2 }, said], request())).toBe("s:9");
    expect(themeAnswerNotice([{ ...said, at: at - 1 }], request())).toBeNull();
    expect(themeAnswerNotice([said], request({ status: "refused" }))).toBeNull();
  });
  it("the server's names of the code's themes are the theme store's", () => {
    expect(THEME_NAMES).toEqual(Object.fromEntries(themes.filter((t) => t.id !== "mada" && t.id !== "dukkan").map((t) => [t.id, { en: t.name.en, ar: t.name.ar }])));
    expect(themeNameOf((en) => en, "lamma", null)).toBe("Lamma");
  });
});

describe("what the checkout shows", () => {
  const at = (state: ThemePayState, price = 39, another: string | null = null) => {
    const { free, form, replaced } = themeCheckout(state, "lamma", price, another);
    return replaced ? { free, form, replaces: replaced.id } : { free, form };
  };
  it("another request: the form is open only in place of the one he saw, while that one waits for this theme", () => {
    const waiting = ready({ request: request() });
    expect(at(waiting, 39, "7")).toEqual({ free: false, form: true, replaces: "7" });
    expect(at(waiting, 39, "6")).toEqual({ free: false, form: false });
    expect(at(waiting, 0, "7")).toEqual({ free: false, form: false });
    expect(at(ready({ request: request(), cliq: { cliq: "", name: "" } }), 39, "7")).toEqual({ free: false, form: false });
    expect(at(ready({ request: request({ theme: "wahj" }) }), 39, "7")).toEqual({ free: false, form: false });
    expect(at(ready({ request: request({ status: "refused" }) }), 39, "7")).toEqual({ free: false, form: true });
  });
  it("a theme made free while his request waits keeps the request in reach; answered or for another theme, it is free", () => {
    expect(at(ready({ request: request() }), 0)).toEqual({ free: false, form: false });
    expect(at(ready({ request: request({ status: "refused" }) }), 0)).toEqual({ free: true, form: false });
    expect(at(ready({ request: request({ theme: "wahj" }) }), 0)).toEqual({ free: true, form: false });
    expect(at({ is: "loading" }, 0)).toEqual({ free: true, form: false });
  });
  it("leaving asks about a number typed only while its box is there, not once a request waits", () => {
    expect(at(ready())).toEqual({ free: false, form: true });
    expect(at(ready({ request: request({ status: "refused" }) }))).toEqual({ free: false, form: true });
    expect([at(ready({ request: request() })), at(ready({ request: request({ theme: "wahj" }) })), at(ready({ cliq: { cliq: "", name: "" } })), at({ is: "loading" })].map((x) => x.form)).toEqual([false, false, false, false]);
  });
});

describe("the bell", () => {
  it("a theme confirmed is heard of once, whatever else came after it", () => {
    const list = [{ id: "s:9", kind: "orderPlaced" }, { id: "s:8", kind: "themePaid", params: { theme: "lamma" } }, { id: "s:3", kind: "themePaid", params: { theme: "wahj" } }];
    expect([newThemePaid(list, "s:3"), newThemePaid(list, "s:8"), newThemePaid([], "")]).toEqual([{ id: "s:8", theme: "lamma" }, null, null]);
  });
  const item = (kind: "themePaid" | "themePaymentRefused", params: Record<string, string>) => ({ id: "s:1", kind, params, at: 1, read: false }) as unknown as Parameters<typeof notificationLink>[0];
  const p = { theme: "lamma", nameEn: "Lamma", nameAr: "لَمّة", amount: "39.000" };
  it("names the theme in the reader's language and leads to it, or back to the checkout with the reason", () => {
    expect(serverNotificationText(item("themePaid", p), "en")).toMatch(/Lamma.*theme is yours/);
    expect(serverNotificationText(item("themePaid", p), "ar")).toContain("لَمّة");
    expect(serverNotificationText(item("themePaymentRefused", { ...p, reason: "No such transfer" }), "en")).toContain("No such transfer");
    expect(notificationLink(item("themePaid", p))).toBe("/themes/mine#theme-lamma");
    expect(notificationLink(item("themePaymentRefused", p))).toBe(payThemeHref("lamma"));
  });
});

/* The tour locks every form, so nobody can upload a receipt there: the plan's payment page and this checkout show it as already
   uploaded, with the rest of the payment under it. Outside the tour the receipt is still asked for first. */
const tourPlan = (lang: "ar" | "en") => <PayPlanBody lang={lang} state={{ is: "ready", info: samplePay("pro", "2027-01-17", "2026-12-30") }} asked="pro" local onPick={none} onSent={none} onStale={none} onRetry={none} />;
function Theme({ lang }: { lang: "ar" | "en" }) {
  const up = useReceipt(lang, true);
  return <ThemePay lang={lang} theme={lamma} pay={paying({ is: "ready", info: sampleThemePay() }, { local: true })} tile={null} typed="" onType={none} up={up} onBusy={none} onPrice={none} onGone={none} onOwned={none} onSee={none} replaced={null} onAnother={none} onBack={none} />;
}
const pages = { plan: tourPlan, theme: (lang: "ar" | "en") => <Theme lang={lang} /> };
const drawPage = (page: keyof typeof pages, lang: "ar" | "en") => renderToStaticMarkup(<PrefsProvider>{pages[page](lang)}</PrefsProvider>);
const tourWords = {
  en: { name: "receipt.jpg", number: "Transfer number", paid: "I&#x27;ve paid", time: "5 to 60 minutes" },
  ar: { name: "إيصال.jpg", number: "رقم التحويل", paid: "دفعت", time: "5 إلى 60 دقيقة" },
};

describe.each([["plan", "en"], ["plan", "ar"], ["theme", "en"], ["theme", "ar"]] as const)("the %s payment (%s)", (page, lang) => {
  const w = tourWords[lang];
  const r = receiptWords[lang];
  it("in the tour: the receipt is there and can't be changed, and the whole payment is under it", () => {
    tour.on = true;
    const html = drawPage(page, lang);
    expect(html).toContain(w.name);
    expect(html).toContain(r.done);
    /* no button that looks alive and does nothing */
    expect(html).not.toContain(r.add);
    expect(html.match(/<button[^>]*fd-change[^>]*>/)?.[0]).toMatch(/ disabled=""/);
    expect(html).toContain("is-off");
    for (const x of [w.number, w.paid, w.time]) expect(html).toContain(x);
    expect(html).toMatch(/type="submit"/);
  });

  it("outside the tour: the receipt is asked for first, and nothing is under it", () => {
    tour.on = false;
    const html = drawPage(page, lang);
    expect(html).toContain(r.add);
    for (const x of [w.name, w.time]) expect(html).not.toContain(x);
    expect(html).not.toMatch(/type="submit"/);
  });
});

it("the tour reads no file", async () => {
  tour.on = true;
  let up: ReceiptUpload | null = null;
  const Hold = () => ((up = useReceipt("en", true)), null);
  renderToStaticMarkup(<Hold />);
  const file = new File(["x"], "mine.png", { type: "image/png" });
  const read = vi.spyOn(file, "arrayBuffer");
  await up!.pick(file);
  tour.on = false;
  expect(read).not.toHaveBeenCalled();
});
